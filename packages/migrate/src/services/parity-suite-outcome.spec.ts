import type { IChildProcessOutcome } from '@stainlex/writer-kit';
import { describe, expect, it } from 'vitest';

import { ParityTestRunner } from '../enums/parity-test-runner.enum.js';
import { describeStartUpFailure, summariseRunFailure } from './parity-suite-outcome.js';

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

describe('parity suite outcomes (M7 task 631)', () => {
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
