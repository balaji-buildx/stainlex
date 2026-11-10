import { cp, mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { basename, dirname, join } from 'node:path';

import { type DiagnosticCollector, DiagnosticSeverity } from '@stainlex/diagnostics';
import type { GitRepositoryService } from '@stainlex/repo';
import type { IChildProcessOutcome, IProcessRunner, IToolchain } from '@stainlex/writer-kit';

import { BaselineCheckUnavailableException } from '../exceptions/baseline-check-unavailable.exception.js';
import type { IBaselineCheckLimits } from '../interfaces/i-baseline-check-limits.js';
import type { IBaselineCompileOutcome } from '../interfaces/i-baseline-compile-outcome.js';
import type { IBaselineCompileRequest } from '../interfaces/i-baseline-compile-request.js';
import type { IBaselineTestFailure } from '../interfaces/i-baseline-test-failure.js';
import type { IScratchCheckRequest } from '../interfaces/i-scratch-check-request.js';
import type { IScratchCheckRun } from '../interfaces/i-scratch-check-run.js';
import { resolveToolInvocation } from './baseline-check-invocation.js';
import {
  readBaselineTestFiles,
  toForwardSlashes,
  toScratchRelativePath,
} from './baseline-test-files.js';
import { compareOrdinal } from './surface-type-text.js';

/** The directory names a seed copy leaves out: installed packages and git's own data. */
const seedExclusions: readonly string[] = ['node_modules', '.git'];

/**
 * Orders two failures by file, then symbol (none first), then message.
 *
 * @param left - one failure.
 * @param right - the other.
 * @returns a negative number when `left` ranks first, a positive one when `right` does.
 */
function compareFailures(left: IBaselineTestFailure, right: IBaselineTestFailure): number {
  const keys: ReadonlyArray<readonly [string, string]> = [
    [left.testFile, right.testFile],
    [left.symbol ?? '', right.symbol ?? ''],
    [left.message, right.message],
  ];
  const decided = keys.map(([a, b]) => compareOrdinal(a, b)).find((order) => order !== 0);
  return decided ?? 0;
}

/**
 * The baseline compile check (F41; design §3.1.4): takes the SDK repository's baseline tests, lays
 * them over a new build's output in a scratch directory and runs the target's type-check commands.
 * A test that no longer type-checks is a break the surface diff may not see, such as a changed
 * parameter type that the surface models differently.
 *
 * @remarks
 * - Every process runs through `IProcessRunner` and `IToolchain`; git runs through
 *   `GitRepositoryService`. The new output and the repository are only read.
 * - Both scratch directories (the baseline's tree and the check's) are removed on every path,
 *   including a failed check.
 * - An error outside the baseline's test files, such as one in the new SDK's own code, is not a
 *   baseline failure and is not reported here; the build's own check step reports it.
 */
export class BaselineCompileCheckService {
  /**
   * @param git - reads the baseline from the SDK repository.
   * @param runner - runs each check command.
   * @param toolchain - finds the executable of each command's toolchain.
   * @param limits - the time and output bounds of one command.
   */
  constructor(
    private readonly git: GitRepositoryService,
    private readonly runner: IProcessRunner,
    private readonly toolchain: IToolchain,
    private readonly limits: IBaselineCheckLimits,
  ) {}

  /**
   * Checks a target's baseline tests against a new build's output.
   *
   * @param request - the target, its reader, the repository, the new output and the commands.
   * @param collector - receives `Breaking/BaselineMissing` (a Note) when the repository has no
   *   baseline, and one `Breaking/BaselineTestFailed` (an Error) per failing test.
   * @returns what was checked and what failed.
   * @throws BaselineCheckUnavailableException when a command cannot start or runs past its limit.
   * @throws ToolchainNotFoundException when a command's toolchain is not on the machine.
   * @throws BaselineCheckOutputUnreadableException when the reader cannot read a tool's output.
   * @throws GitCommandFailedException when git cannot run or the path is not a repository.
   */
  async check(
    request: IBaselineCompileRequest,
    collector: DiagnosticCollector,
  ): Promise<IBaselineCompileOutcome> {
    const baselineRevision = await this.git.findBaseline(
      request.repositoryPath,
      request.releaseBranch,
    );
    if (baselineRevision === null) {
      collector.add({
        code: 'Breaking/BaselineMissing',
        severity: DiagnosticSeverity.note,
        message: `The ${request.target} SDK repository has no baseline to check, so its breaking changes are not compared.`,
        location: { spec: null, config: null },
        target: request.target,
        fix: null,
      });
      return { baselineRevision, checkedFiles: [], failures: [] };
    }
    const baselineDirectory = await mkdtemp(join(tmpdir(), 'stainlex-baseline-tree-'));
    try {
      await this.git.archiveRevision(request.repositoryPath, baselineRevision, baselineDirectory);
      const files = await readBaselineTestFiles(baselineDirectory, request.reader.baselineTests);
      const checkedFiles = files.map((file) => file.path);
      const run = await this.runInScratch({
        seedDirectory: request.newOutputDirectory,
        files,
        commands: request.checkCommands,
      });
      const failures = this.listFailures(request, run, new Set(checkedFiles));
      for (const failure of failures) {
        collector.add({
          code: 'Breaking/BaselineTestFailed',
          severity: DiagnosticSeverity.error,
          message: this.describeFailure(failure),
          location: { spec: null, config: null },
          target: request.target,
          fix: null,
        });
      }
      return { baselineRevision, checkedFiles, failures };
    } finally {
      await rm(baselineDirectory, { recursive: true, force: true });
    }
  }

  /**
   * Runs commands in a scratch directory: a seed copied in, files written over it, then each command
   * in order. The directory is removed whether or not a command fails.
   *
   * @param request - the seed, the files and the commands.
   * @returns the directory's path (already removed) and one outcome per command.
   * @throws ToolchainNotFoundException when a command's toolchain is not on the machine.
   * @throws BaselineCheckUnavailableException when a package bin is not installed.
   */
  async runInScratch(request: IScratchCheckRequest): Promise<IScratchCheckRun> {
    const scratchDirectory = await mkdtemp(join(tmpdir(), 'stainlex-baseline-check-'));
    try {
      if (request.seedDirectory !== null) {
        await cp(request.seedDirectory, scratchDirectory, {
          recursive: true,
          filter: (source) => !seedExclusions.includes(basename(source)),
        });
      }
      for (const file of request.files) {
        await mkdir(dirname(join(scratchDirectory, file.path)), { recursive: true });
        await writeFile(join(scratchDirectory, file.path), file.bytes);
      }
      const outcomes: IChildProcessOutcome[] = [];
      for (const command of request.commands) {
        const invocation = resolveToolInvocation(this.toolchain, command);
        outcomes.push(
          await this.runner.run({
            command: invocation.executable,
            args: invocation.args,
            cwd: scratchDirectory,
            environment: {},
            timeoutMs: this.limits.timeoutMs,
            outputLimitChars: this.limits.outputLimitChars,
            isEnvironmentIsolated: false,
          }),
        );
      }
      return { scratchDirectory, outcomes };
    } finally {
      await rm(scratchDirectory, { recursive: true, force: true });
    }
  }

  /**
   * Reads each command's output through the target's reader and keeps the failures in the baseline's
   * test files, each once, sorted by file, symbol and message.
   *
   * @throws BaselineCheckUnavailableException when a command did not start or timed out.
   */
  private listFailures(
    request: IBaselineCompileRequest,
    run: IScratchCheckRun,
    testFiles: ReadonlySet<string>,
  ): IBaselineTestFailure[] {
    const failureByKey = new Map<string, IBaselineTestFailure>();
    run.outcomes.forEach((outcome, index) => {
      const executable = request.checkCommands[index]?.command ?? 'a check command';
      if (outcome.spawnError !== null || outcome.timedOut) {
        throw new BaselineCheckUnavailableException(
          executable,
          outcome.spawnError ?? 'it ran past its time limit',
        );
      }
      for (const parsed of request.reader.parseCheckFailures(outcome.output)) {
        const testFile = toScratchRelativePath(parsed.testFile, run.scratchDirectory);
        if (testFiles.has(testFile)) {
          const failure = { ...parsed, testFile };
          failureByKey.set(JSON.stringify([testFile, failure.symbol, failure.message]), failure);
        }
      }
    });
    return [...failureByKey.values()].sort(compareFailures);
  }

  /**
   * Writes a failure as the diagnostic's message, naming the test file and the symbol.
   *
   * @param failure - the failing test.
   * @returns the message.
   */
  private describeFailure(failure: IBaselineTestFailure): string {
    const symbol = failure.symbol === null ? '' : ` (symbol ${failure.symbol})`;
    return `The baseline test ${toForwardSlashes(failure.testFile)}${symbol} no longer type-checks against the new output: ${failure.message}`;
  }
}
