import type { IChildProcessOutcome } from '@stainlex/writer-kit';
import { describe, expect, it } from 'vitest';

import { paritySuites } from '../constants/parity-runner.constant.js';
import { ParityCheckKind } from '../enums/parity-check-kind.enum.js';
import { ParityCheckStatus } from '../enums/parity-check-status.enum.js';
import { ParityTestRunner } from '../enums/parity-test-runner.enum.js';
import type { IParitySuite } from '../interfaces/i-parity-suite.js';
import {
  compareSuiteRecordings,
  describeStartUpFailure,
  summariseRunFailure,
} from './parity-suite-outcome.js';
import { WireComparisonService } from './wire-comparison.service.js';

/**
 * A suite command's outcome.
 *
 * @param exitCode - its exit code, or `null` when a signal ended it.
 * @param output - what it printed.
 * @param signal - the signal that ended it, or `null`.
 * @returns the outcome.
 */
function toOutcome(
  exitCode: number | null,
  output: string,
  signal: NodeJS.Signals | null = null,
): IChildProcessOutcome {
  return {
    exitCode,
    signal,
    timedOut: false,
    spawnError: null,
    stdout: output,
    stderr: '',
    output,
    outputHead: output,
    outputChars: output.length,
    isOutputCut: false,
  };
}

/** Go's output for a module that cannot be set up, as Go 1.27.3 printed it offline. */
const goSetupFailedOutput =
  'go: downloading example.com/missing v1.0.0\n# example.com/gom\na.go:3:8: module lookup disabled by GOPROXY=off\nFAIL\texample.com/gom [setup failed]\nFAIL\n';

/**
 * `go test -v` on a module whose tests all skip, as Go 1.27.3 printed it (task 635): a parent whose
 * subtests all skip prints `--- PASS`, so only the leaves are read.
 */
const goAllSkippedOutput =
  '=== RUN   TestA\n    s_test.go:3: x\n--- SKIP: TestA (0.00s)\n=== RUN   TestB\n=== RUN   TestB/sub\n    s_test.go:4: y\n--- PASS: TestB (0.00s)\n    --- SKIP: TestB/sub (0.00s)\nPASS\nok  \texample.com/s\t1.633s\n';

/** `go test -v` on a module with one test that ran and passed beside one that skipped. */
const goRanOutput =
  '=== RUN   TestA\n--- SKIP: TestA (0.00s)\n=== RUN   TestC\n--- PASS: TestC (0.00s)\nPASS\nok  \texample.com/s\t0.912s\n';

/** pytest 9.0.2's summary line for a suite whose tests all skip, as observed (task 635). */
const pytestAllSkippedOutput =
  'tests\\test_s.py ss [100%]\n\n============================= 2 skipped in 0.01s ==============================\n';

/** pytest 9.0.2's summary line for a suite with one test that ran and passed. */
const pytestRanOutput =
  '\n======================== 1 passed, 2 skipped in 0.01s =========================\n';

/**
 * Finds a target's production suite.
 *
 * @param target - the target.
 * @returns its suite.
 */
function requireSuite(target: string): IParitySuite {
  const suite = paritySuites.find((candidate) => candidate.target === target);
  if (suite === undefined) {
    throw new Error(`no suite for ${target}`);
  }
  return suite;
}

/**
 * Compares two silent runs (no request sent by either tree) that printed the given output.
 *
 * @param target - the suite's target.
 * @param output - what each tree's one suite command printed, exiting `0`.
 * @returns the comparison.
 */
function compareSilentRuns(
  target: string,
  output: string,
): ReturnType<typeof compareSuiteRecordings> {
  const recording = { requests: [], outcomes: [toOutcome(0, output)] };
  return compareSuiteRecordings(new WireComparisonService(), null, requireSuite(target), [
    recording,
    recording,
  ]);
}

/** §5's empty-recording difference, which a silent suite that ran its tests keeps. */
const emptyRecordingDifference = {
  check: ParityCheckKind.wire,
  subject: 'the baseline recording',
  detail: "the baseline's tests sent no request, so the recordings prove nothing",
};

describe('parity suite outcomes (M7 task 631)', () => {
  it('leaves check 3 not run for a silent baseline whose every Go or pytest test skipped', () => {
    for (const [target, output] of [
      ['go', goAllSkippedOutput],
      ['python', pytestAllSkippedOutput],
    ] as const) {
      const comparison = compareSilentRuns(target, output);
      expect(comparison.checks.at(-1)).toEqual({
        check: ParityCheckKind.wire,
        status: ParityCheckStatus.notRun,
        reason: 'the baseline suite skipped every test (it exited 0 and sent no request)',
      });
      expect(comparison.differences).toEqual([]);
    }
  });

  it('keeps the empty-recording difference for a silent baseline whose Go or pytest tests ran', () => {
    for (const [target, output] of [
      ['go', goRanOutput],
      ['python', pytestRanOutput],
    ] as const) {
      const comparison = compareSilentRuns(target, output);
      expect(comparison.checks.at(-1)?.status).toBe(ParityCheckStatus.failed);
      expect(comparison.differences).toEqual([emptyRecordingDifference]);
    }
  });

  it('classifies every pytest start-up exit code, Go [setup failed] and a signal', () => {
    expect(
      [2, 3, 4, 5].map((exitCode) =>
        describeStartUpFailure(ParityTestRunner.pytest, toOutcome(exitCode, 'output')),
      ),
    ).toEqual([
      'it exited 2 (interrupted): output',
      'it exited 3 (internal error): output',
      'it exited 4 (usage error): output',
      'it exited 5 (no tests collected): output',
    ]);
    expect(
      describeStartUpFailure(ParityTestRunner.pytest, toOutcome(1, 'FAILED tests/a.py::b')),
    ).toBeNull();
    expect(describeStartUpFailure(ParityTestRunner.goTest, toOutcome(1, goSetupFailedOutput))).toBe(
      `it exited 1 before its tests ran: ${goSetupFailedOutput.replaceAll(/\s+/g, ' ').trim()}`,
    );
    expect(
      describeStartUpFailure(ParityTestRunner.goTest, toOutcome(null, 'killed', 'SIGKILL')),
    ).toBe('it was ended by SIGKILL: killed');
  });

  it('summarises a failed run without its output, so the summary never changes between runs', () => {
    expect([
      summariseRunFailure(ParityTestRunner.pytest, toOutcome(2, 'in 0.12s at /tmp/x')),
      summariseRunFailure(ParityTestRunner.pytest, toOutcome(1, 'in 0.31s')),
      summariseRunFailure(ParityTestRunner.goTest, toOutcome(1, goSetupFailedOutput)),
      summariseRunFailure(ParityTestRunner.goTest, toOutcome(1, 'FAIL\texample.com/sdk\t0.512s')),
      summariseRunFailure(ParityTestRunner.goTest, toOutcome(null, '', 'SIGTERM')),
    ]).toEqual([
      'exited 2 (interrupted)',
      'exited 1',
      'exited 1 with a package [setup failed]',
      'exited 1',
      'was ended by SIGTERM',
    ]);
  });
});
