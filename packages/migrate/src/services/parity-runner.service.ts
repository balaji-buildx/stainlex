import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { DiagnosticSeverity } from '@stainlex/diagnostics';
import { RevisionNotFoundException } from '@stainlex/repo';
import {
  describeSurfaceChange,
  type IScratchFile,
  type ISurfaceReader,
  readBaselineTestFiles,
} from '@stainlex/surface';

import { parityCheckNumbers } from '../constants/adoption-drift.constant.js';
import {
  baselineMissingCode,
  publicSurfaceChangedCode,
} from '../constants/parity-runner.constant.js';
import { ParityCheckKind } from '../enums/parity-check-kind.enum.js';
import { ParityTargetUnsupportedException } from '../exceptions/parity-target-unsupported.exception.js';
import { WireRecordingUnavailableException } from '../exceptions/wire-recording-unavailable.exception.js';
import type { IParityCheckRequest } from '../interfaces/i-parity-check-request.js';
import type { IParityComparison } from '../interfaces/i-parity-comparison.js';
import type { IParityDifference } from '../interfaces/i-parity-difference.js';
import type { IParityFixtureRequest } from '../interfaces/i-parity-fixture-request.js';
import type { IParityResult } from '../interfaces/i-parity-result.js';
import type { IParityRunnerParts } from '../interfaces/i-parity-runner-parts.js';
import type { IParitySuite } from '../interfaces/i-parity-suite.js';
import type { IWireRecording } from '../interfaces/i-wire-recording.js';
import type { IParityCheck } from '../ports/parity-check.port.js';
import {
  hasParity,
  joinComparisons,
  toCheckOutcome,
  toNotRunDifferences,
  toNotRunOutcome,
  writeParityResult,
} from './parity-comparison.js';
import {
  describeStartUpFailure,
  listFailingOnBoth,
  listRunDifferences,
} from './parity-suite-outcome.js';
import { runInSuiteTree } from './parity-suite-tree.js';
import { resolveTreeEnvironment } from './parity-tree-environment.js';

/** What stands in for a recording the recorder did not return, which never happens for two trees. */
const missingRecording: IWireRecording = { requests: [], outcomes: [] };

/** The three checks, in order. */
const allChecks: readonly ParityCheckKind[] = [
  ParityCheckKind.compiledTests,
  ParityCheckKind.surface,
  ParityCheckKind.wire,
];

/**
 * The per-fixture parity runner (output parity §3–§5, M7 design §3.4): runs check 1 (the baseline's
 * tests compiled against the new SDK, then run on the mock), check 2 (the public surface diff) and
 * check 3 (the wire recordings), and implements `adopt`'s `IParityCheck`.
 *
 * @remarks
 * - **Two entry points.** `check` is `adopt`'s port: it returns differences and raises nothing,
 *   since `adopt` raises `Adoption/PublicSurfaceDrift` for each; a check that did not run comes back
 *   as a difference, failing toward public drift. `run` is a fixture's run: it resolves the baseline
 *   ref, raises `Parity/PublicSurfaceChanged` (Error) per difference or `Parity/BaselineMissing`
 *   (Error), and writes `parity-result.json`.
 * - **Check 2 reports every surface change**, whatever a target's rules would call it: output parity
 *   §6 makes additive drift drift too, and `adopt`'s drift classification does the same.
 * - **Check 1's compile step comes first.** When a baseline test no longer compiles, its run on the
 *   mock and check 3 are recorded as not run: the tests cannot build against the new SDK, so running
 *   them would only report the same failure again, once per request. A stainlex rule, not a
 *   Stainless one.
 * - **One suite run serves check 1's run and check 3.** The baseline's tests run once on the
 *   baseline SDK and once on a copy of the new SDK with those tests laid over it. Failing tests on
 *   the new SDK are check 1's finding, except a test that fails on the baseline too: that is no
 *   regression, so it is listed as `failingOnBaseline` instead. What each run sent is check 3's.
 * - **Each tree runs its own SDK.** A Python tree's suite gets `PYTHONPATH` with that tree's import
 *   root first, and an import guard refuses a package that resolves outside the tree, so an
 *   installed copy can never make the two runs alike.
 * - **A baseline suite that never reaches its tests stops the run** (pytest exit 2–5, a Go package
 *   that does not build), so a broken baseline is never compared as an empty recording. A run that
 *   exits `0` having sent nothing (every test skipped) is compared, and the comparison reports the
 *   empty baseline.
 * - Python and Go have suites (`paritySuites`). For another target checks 1 and 3 do not run.
 */
export class ParityRunnerService implements IParityCheck {
  /**
   * @param parts - git, the compile check, the readers and surface diff, the wire services, the
   *   suites, the ports and the throwaway collector.
   */
  constructor(private readonly parts: IParityRunnerParts) {}

  /**
   * Compares two trees of one target for `adopt`.
   *
   * @param request - the target, both trees, the spec and the idempotency header.
   * @returns every difference in check order; when there is none, one per check that did not run.
   * @throws WireRecordingUnavailableException when the baseline's suite does not reach its tests.
   * @throws BaselineCheckUnavailableException when a compile command cannot start or runs too long.
   * @throws SurfaceExtractionException when a reader cannot read a tree.
   */
  async check(request: IParityCheckRequest): Promise<readonly IParityDifference[]> {
    const comparison = await this.compare(request);
    return comparison.differences.length > 0
      ? comparison.differences
      : toNotRunDifferences(comparison.checks);
  }

  /**
   * Runs the three checks for one fixture against its baseline ref.
   *
   * @param request - the fixture, its repository and baseline ref, the new SDK, the spec, where the
   *   result goes and the collector.
   * @returns the result, also written to `request.resultPath`.
   * @throws ParityTargetUnsupportedException when no reader understands the target.
   * @throws WireRecordingUnavailableException when the baseline's suite does not reach its tests.
   * @throws GitCommandFailedException when git cannot read the repository.
   */
  async run(request: IParityFixtureRequest): Promise<IParityResult> {
    if (!this.parts.readers.some(({ target }) => target === request.target)) {
      throw new ParityTargetUnsupportedException(request.target);
    }
    const baselineRevision = await this.resolveBaseline(request);
    if (baselineRevision === null) {
      const comparison = this.toNotRunComparison(
        allChecks,
        `the baseline ref ${request.baselineRef} is missing`,
      );
      return this.finish(request, null, comparison);
    }
    const baselineDirectory = await mkdtemp(join(tmpdir(), 'stainlex-parity-baseline-'));
    try {
      const { gitRepositoryService } = this.parts;
      await gitRepositoryService.archiveRevision(
        request.repositoryPath,
        baselineRevision,
        baselineDirectory,
      );
      const comparison = await this.compare({ ...request, baselineDirectory });
      return await this.finish(request, baselineRevision, comparison);
    } finally {
      await rm(baselineDirectory, { recursive: true, force: true });
    }
  }

  /**
   * Resolves a fixture's baseline ref.
   *
   * @param request - the repository and the ref.
   * @returns the commit, or `null` when the repository has no such ref.
   */
  private async resolveBaseline(request: IParityFixtureRequest): Promise<string | null> {
    try {
      return await this.parts.gitRepositoryService.resolveRevision(
        request.repositoryPath,
        request.baselineRef,
      );
    } catch (error) {
      if (error instanceof RevisionNotFoundException) {
        return null;
      }
      throw error;
    }
  }

  /**
   * Raises a fixture's diagnostics, then builds and writes its result.
   *
   * @param request - the fixture, the result path and the collector.
   * @param baselineRevision - the baseline's commit, or `null` when the ref is missing.
   * @param comparison - what the checks found.
   * @returns the result.
   */
  private async finish(
    request: IParityFixtureRequest,
    baselineRevision: string | null,
    comparison: IParityComparison,
  ): Promise<IParityResult> {
    if (baselineRevision === null || comparison.checkedFiles.length === 0) {
      const what = baselineRevision === null ? 'its ref' : 'its tests';
      this.raise(
        request,
        baselineMissingCode,
        `The ${request.target} parity baseline ${request.baselineRef} of ${request.fixture} cannot be built: ${what} cannot be found.`,
      );
    }
    for (const { check, subject, detail } of comparison.differences) {
      this.raise(
        request,
        publicSurfaceChangedCode,
        `Parity check ${String(parityCheckNumbers[check])} (${check}) finds a difference in the ${request.target} SDK of ${request.fixture} at ${subject}: ${detail}.`,
      );
    }
    const result: IParityResult = {
      fixture: request.fixture,
      target: request.target,
      baselineRef: request.baselineRef,
      baselineRevision,
      hasParity: hasParity(comparison),
      ...comparison,
    };
    await writeParityResult(request.resultPath, result);
    return result;
  }

  /**
   * Raises one Error for a fixture's target.
   *
   * @param request - the target and the collector.
   * @param code - `Parity/PublicSurfaceChanged` or `Parity/BaselineMissing`.
   * @param message - the message.
   */
  private raise(request: IParityFixtureRequest, code: string, message: string): void {
    request.collector.add({
      code,
      severity: DiagnosticSeverity.error,
      message,
      location: { spec: null, config: null, surface: null },
      target: request.target,
      fix: null,
    });
  }

  /**
   * Runs the three checks on two trees.
   *
   * @param request - the target, both trees, the spec and the idempotency header.
   * @returns what they found, in check order.
   */
  private async compare(request: IParityCheckRequest): Promise<IParityComparison> {
    const reader = this.parts.readers.find(({ target }) => target === request.target);
    if (reader === undefined) {
      return this.toNotRunComparison(
        allChecks,
        `no surface reader understands the ${request.target} target`,
      );
    }
    const [baselineSurface, headSurface] = await Promise.all([
      reader.read(request.baselineDirectory),
      reader.read(request.headDirectory),
    ]);
    const surfaceDifferences = this.parts.surfaceDiffService
      .diff(baselineSurface, headSurface)
      .map((change) => ({
        check: ParityCheckKind.surface,
        subject: change.path,
        detail: describeSurfaceChange(change),
      }));
    const files = await readBaselineTestFiles(request.baselineDirectory, reader.baselineTests);
    return joinComparisons([
      await this.compareTests(request, reader, files),
      {
        checks: [toCheckOutcome(ParityCheckKind.surface, surfaceDifferences)],
        differences: surfaceDifferences,
        checkedFiles: [],
        failingOnBaseline: [],
      },
    ]);
  }

  /**
   * Checks 1 and 3: compiles the baseline's tests against the new SDK, then runs them on both SDKs.
   *
   * @param request - the target, both trees, the spec and the idempotency header.
   * @param reader - the target's reader, whose layout says which files are tests.
   * @param files - the baseline's test files.
   * @returns the two checks' outcomes and differences, and the files checked.
   */
  private async compareTests(
    request: IParityCheckRequest,
    reader: ISurfaceReader,
    files: readonly IScratchFile[],
  ): Promise<IParityComparison> {
    const checkedFiles = files.map(({ path }) => path);
    const suite = this.parts.suites.find(({ target }) => target === request.target);
    if (suite === undefined || files.length === 0) {
      const reason =
        suite === undefined
          ? `checks 1 and 3 cannot run the ${request.target} target's tests`
          : "the baseline holds no tests under its target's test layout";
      return {
        ...this.toNotRunComparison([ParityCheckKind.compiledTests, ParityCheckKind.wire], reason),
        checkedFiles,
      };
    }
    const compileDifferences = await this.compileTests(request, reader, suite);
    if (compileDifferences.length > 0) {
      return {
        checks: [
          toCheckOutcome(ParityCheckKind.compiledTests, compileDifferences),
          toNotRunOutcome(
            ParityCheckKind.wire,
            "check 1's compile step failed, so the baseline's tests cannot run",
          ),
        ],
        differences: compileDifferences,
        checkedFiles,
        failingOnBaseline: [],
      };
    }
    return { ...(await this.runTests(request, reader, suite, files)), checkedFiles };
  }

  /**
   * Check 1's compile step: the baseline's tests type-checked against the new SDK (M6).
   *
   * @param request - the target and both trees.
   * @param reader - the target's reader.
   * @param suite - the target's compile commands.
   * @returns one difference per failing test, or per failed command naming none.
   */
  private async compileTests(
    request: IParityCheckRequest,
    reader: ISurfaceReader,
    suite: IParitySuite,
  ): Promise<IParityDifference[]> {
    const outcome = await this.parts.baselineCompileCheckService.checkDirectory(
      {
        target: request.target,
        reader,
        newOutputDirectory: request.headDirectory,
        buildConfigFiles: null,
        checkCommands: suite.checkCommands,
      },
      request.baselineDirectory,
      this.parts.createCollector(),
    );
    return outcome.failures.map((failure) => ({
      check: ParityCheckKind.compiledTests,
      subject: failure.testFile ?? 'the baseline check',
      detail:
        failure.symbol === null
          ? `it no longer compiles against the new SDK: ${failure.message}`
          : `it no longer compiles against the new SDK (symbol ${failure.symbol}): ${failure.message}`,
    }));
  }

  /**
   * Check 1's run on the mock and check 3: the baseline's suite on the baseline SDK, then on the new
   * SDK with the baseline's tests laid over it, both through the recording proxy.
   *
   * @param request - both trees, the spec and the idempotency header.
   * @param reader - the target's reader, whose layout says which files are tests.
   * @param suite - the target's suite commands.
   * @param files - the baseline's test files.
   * @returns the two checks' outcomes and differences.
   * @throws WireRecordingUnavailableException when the baseline's suite does not reach its tests.
   */
  private async runTests(
    request: IParityCheckRequest,
    reader: ISurfaceReader,
    suite: IParitySuite,
    files: readonly IScratchFile[],
  ): Promise<Omit<IParityComparison, 'checkedFiles'>> {
    const recordings = await runInSuiteTree(
      request.headDirectory,
      reader.baselineTests,
      files,
      async (tree) =>
        this.parts.wireRecordingService.record({
          specPath: request.specPath,
          trees: await Promise.all(
            [request.baselineDirectory, tree].map(async (directory) => ({
              directory,
              environment: await resolveTreeEnvironment(this.parts, suite, directory),
            })),
          ),
          commands: suite.wireCommands,
          environment: suite.environment,
        }),
    );
    const [baseline = missingRecording, head = missingRecording] = recordings;
    this.assertSuiteStarted(suite, baseline);
    const failingOnBaseline = listFailingOnBoth(suite, baseline.outcomes, head.outcomes);
    const runDifferences = listRunDifferences(suite, head.outcomes, failingOnBaseline);
    const wireDifferences = this.parts.wireComparisonService.compare({
      baseline: baseline.requests,
      head: head.requests,
      idempotencyHeader: request.idempotencyHeader,
    });
    return {
      checks: [
        toCheckOutcome(ParityCheckKind.compiledTests, runDifferences),
        toCheckOutcome(ParityCheckKind.wire, wireDifferences),
      ],
      differences: [...runDifferences, ...wireDifferences],
      failingOnBaseline,
    };
  }

  /**
   * Refuses a baseline suite run that never reached its tests (task 630's follow-up 2).
   *
   * @param suite - the target's suite.
   * @param recording - the baseline SDK's run.
   * @throws WireRecordingUnavailableException with the runner's real reason.
   */
  private assertSuiteStarted(suite: IParitySuite, recording: IWireRecording): void {
    recording.outcomes.forEach((outcome, index) => {
      const reason = describeStartUpFailure(suite.testRunner, outcome);
      if (reason !== null) {
        const command = suite.wireCommands[index]?.command ?? 'a suite command';
        throw new WireRecordingUnavailableException(`${command} on the baseline SDK`, reason);
      }
    });
  }

  /**
   * Builds the comparison of checks that did not run.
   *
   * @param checks - the checks.
   * @param reason - why, ending without a full stop.
   * @returns their outcomes, no difference and no checked file.
   */
  private toNotRunComparison(
    checks: readonly ParityCheckKind[],
    reason: string,
  ): IParityComparison {
    return {
      checks: checks.map((check) => toNotRunOutcome(check, reason)),
      differences: [],
      checkedFiles: [],
      failingOnBaseline: [],
    };
  }
}
