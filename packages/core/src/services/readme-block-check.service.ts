import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

import {
  type IReadmeBlockUnit,
  type ReadmeBlockUnitService,
  readmeCheckTsconfigFileName,
  readmeFilePath,
  readmeUnitDirectory,
} from '@stainlex/artefacts';
import {
  type DiagnosticCollector,
  DiagnosticSeverity,
  type IDiagnostic,
} from '@stainlex/diagnostics';
import { typescriptCompilerCommand } from '@stainlex/target-typescript';

import { readmeTypeCheckFailedCode } from '../constants/target-check-codes.constant.js';
import { ReadmeBlockCheckOutputException } from '../exceptions/readme-block-check-output.exception.js';
import type { IChildProcessOutcome } from '../interfaces/i-child-process-outcome.js';
import type { IReadmeBlockCheckRequest } from '../interfaces/i-readme-block-check-request.js';
import type { IReadmeBlockError } from '../interfaces/i-readme-block-error.js';
import type { CheckCommandRunnerService } from './check-command-runner.service.js';
import type { ChildProcessService } from './child-process.service.js';

/**
 * One error line of `tsc --pretty false` in a README unit: block, line, column, code and message.
 */
const unitErrorPattern = new RegExp(
  `^${readmeUnitDirectory}/(\\d+)\\.ts\\((\\d+),(\\d+)\\): error (TS\\d+): (.*)$`,
);

/** How tsc indents the lines that continue an error's message. */
const continuationIndent = '  ';

/** How many errors of one block its finding names; the rest are counted. */
const shownErrorsPerBlock = 3;

/**
 * How much of the compiler's output is kept. Every error must be read to be attributed, so the cap
 * is far above what a README's blocks print; only a cut first line is ever lost.
 */
const compilerOutputLimitChars = 1_000_000;

/** How much of unreadable output an internal fault quotes. */
const faultOutputChars = 2000;

/** The fix every `ReadmeExample/TypeCheckFailed` suggests. */
const typeCheckFailedFix =
  "Correct the README example's params in readme.example_requests, or the SDK, so the block compiles.";

/**
 * Type-checks every TypeScript block of a target's README against its SDK: one unit per block in
 * the check-only directory, one tsc run over them all, and one `ReadmeExample/TypeCheckFailed` per
 * failing block (F34, Gate TS-6, OD-61).
 *
 * @remarks
 * - The units are written to `readme/<n>.ts` in the check-only directory, never into the SDK, which
 *   ships without them. `tsconfig.readme.json` there compiles them against the SDK's sources.
 * - One process with N root files, not N processes: each unit is a module of its own, so an error
 *   is attributed by file name, and the cost is one compiler start whatever the README holds.
 * - A failing block is an Error, like `TestCommandError`, so the build reports failing; it does not
 *   fail the target's checks, so the SDK and its README are still written (OD-61).
 * - The finding is located at its README line, in the message: the diagnostic has no spec or
 *   config location (OD-61).
 */
export class ReadmeBlockCheckService {
  /**
   * @param readmeBlockUnitService - turns the README's blocks into units.
   * @param childProcessService - runs the compiler, on the one spawn path `stop` reaches.
   * @param checkCommandRunnerService - finds the compiler in stainlex's own installation.
   * @param timeoutMs - how long the compiler may run.
   */
  constructor(
    private readonly readmeBlockUnitService: ReadmeBlockUnitService,
    private readonly childProcessService: ChildProcessService,
    private readonly checkCommandRunnerService: CheckCommandRunnerService,
    private readonly timeoutMs: number,
  ) {}

  /**
   * Type-checks a README's blocks and reports each one that does not compile.
   *
   * @param request - the target, the SDK model, the README and the check-only directory.
   * @param collector - receives one `ReadmeExample/TypeCheckFailed` per failing block, in block
   *   order.
   * @throws CheckCommandUnavailableException when tsc is not installed with stainlex.
   * @throws ReadmeBlockCheckOutputException when tsc fails without naming a README unit.
   */
  async check(request: IReadmeBlockCheckRequest, collector: DiagnosticCollector): Promise<void> {
    const { target, workingDirectory } = request;
    const units = this.readmeBlockUnitService.buildUnits(request.model, request.readmeContent);
    if (units.length === 0) {
      return;
    }
    await mkdir(join(workingDirectory, readmeUnitDirectory), { recursive: true });
    await Promise.all(
      units.map(({ file }) => writeFile(join(workingDirectory, file.path), file.content, 'utf8')),
    );
    const outcome = await this.childProcessService.run({
      command: process.execPath,
      args: [
        this.checkCommandRunnerService.resolveInstalledPath(target, typescriptCompilerCommand),
        '--noEmit',
        '--pretty',
        'false',
        '-p',
        readmeCheckTsconfigFileName,
      ],
      cwd: workingDirectory,
      environment: {},
      timeoutMs: this.timeoutMs,
      outputLimitChars: compilerOutputLimitChars,
      isEnvironmentIsolated: false,
    });
    if (outcome.exitCode === 0) {
      return;
    }
    const errors = this.parseErrors(outcome);
    for (const unit of units) {
      const unitErrors = errors.filter(({ blockIndex }) => blockIndex === unit.block.index);
      if (unitErrors.length > 0) {
        collector.add(this.toTypeCheckFailure(target, unit, unitErrors));
      }
    }
  }

  /**
   * Reads the errors of a failed compiler run.
   *
   * @param outcome - how the run ended and what it printed.
   * @returns every error, in the order printed.
   * @throws ReadmeBlockCheckOutputException when a line is neither a unit's error nor its
   *   continuation, or when no error is printed at all.
   * @remarks Output that outgrew the cap starts mid-line, so its first line is dropped.
   */
  private parseErrors(outcome: IChildProcessOutcome): readonly IReadmeBlockError[] {
    const lines = outcome.output.split(/\r?\n/);
    const errors: IReadmeBlockError[] = [];
    for (const line of outcome.isOutputCut ? lines.slice(1) : lines) {
      const match = unitErrorPattern.exec(line);
      const previous = errors.at(-1);
      if (match !== null) {
        errors.push(this.toBlockError(match));
      } else if (line.startsWith(continuationIndent) && previous !== undefined) {
        previous.message = `${previous.message} ${line.trim()}`;
      } else if (line.trim() !== '') {
        throw new ReadmeBlockCheckOutputException(this.describeFault(outcome));
      }
    }
    if (errors.length === 0) {
      throw new ReadmeBlockCheckOutputException(this.describeFault(outcome));
    }
    return errors;
  }

  /**
   * Reads one matched error line.
   *
   * @param match - the line matched by `unitErrorPattern`.
   */
  private toBlockError(match: RegExpExecArray): IReadmeBlockError {
    const [, blockIndex, line, column, code = '', message = ''] = match;
    return {
      blockIndex: Number(blockIndex),
      line: Number(line),
      column: Number(column),
      code,
      message,
    };
  }

  /**
   * Describes one failing block as its `ReadmeExample/TypeCheckFailed`.
   *
   * @param target - the target the README belongs to.
   * @param unit - the block's unit, which maps a unit line back to a README line.
   * @param errors - the block's errors: the first few are named at their README line and column,
   *   the rest counted.
   */
  private toTypeCheckFailure(
    target: string,
    unit: IReadmeBlockUnit,
    errors: readonly IReadmeBlockError[],
  ): IDiagnostic {
    const { block, preambleLineCount } = unit;
    const shown = errors.slice(0, shownErrorsPerBlock).map((error) => {
      const readmeLine = block.startLine + error.line - preambleLineCount - 1;
      return `${readmeFilePath}:${readmeLine}:${error.column} ${error.code} ${error.message}`;
    });
    const hiddenCount = errors.length - shown.length;
    const heading = block.heading === null ? '' : ` (${block.heading})`;
    const more = hiddenCount > 0 ? `, and ${hiddenCount} more.` : '';
    return {
      code: readmeTypeCheckFailedCode,
      severity: DiagnosticSeverity.error,
      message: `README block ${block.index}${heading} does not type-check: ${shown.join('; ')}${more}`,
      location: { spec: null, config: null },
      target,
      fix: typeCheckFailedFix,
    };
  }

  /**
   * Says how an unreadable run ended, with the start of what it printed.
   */
  private describeFault(outcome: IChildProcessOutcome): string {
    const ending = outcome.timedOut
      ? `timed out after ${this.timeoutMs} ms`
      : (outcome.spawnError ?? `exited with code ${String(outcome.exitCode)}`);
    return `${ending}: ${outcome.output.slice(0, faultOutputChars)}`;
  }
}
