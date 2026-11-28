import type { IChildProcessOutcome } from '@stainlex/writer-kit';

import {
  goFailurePattern,
  goStartUpFailureMarkers,
  pytestFailurePattern,
  pytestStartUpExitCodes,
  suiteOutputTailChars,
} from '../constants/parity-runner.constant.js';
import { ParityCheckKind } from '../enums/parity-check-kind.enum.js';
import { ParityTestRunner } from '../enums/parity-test-runner.enum.js';
import type { IParityDifference } from '../interfaces/i-parity-difference.js';
import type { IParitySuite } from '../interfaces/i-parity-suite.js';

/**
 * Keeps the end of a command's output, on one line.
 *
 * @param output - what the command printed.
 * @returns at most {@link suiteOutputTailChars} characters, whitespace runs collapsed.
 */
export function toOutputTail(output: string): string {
  return output.slice(-suiteOutputTailChars).replaceAll(/\s+/g, ' ').trim();
}

/**
 * Lists the failing tests a suite command named.
 *
 * @param testRunner - the runner that printed the output.
 * @param output - what it printed.
 * @returns each failing test's id, once, in the order printed.
 */
export function listFailingTests(testRunner: ParityTestRunner, output: string): string[] {
  const pattern = testRunner === ParityTestRunner.pytest ? pytestFailurePattern : goFailurePattern;
  return [...new Set([...output.matchAll(pattern)].map((match) => match[1] ?? ''))];
}

/**
 * Says why a suite command never got to its tests, so its empty recording is never compared as if
 * the tests had run and sent nothing.
 *
 * @param testRunner - the runner the command ran.
 * @param outcome - how it ended.
 * @returns the reason, ending without a full stop; `null` when the tests ran, whether or not they
 *   passed. A run that exits `0` having sent nothing (every test skipped, as in hypeman-go 0.21.0)
 *   ran its tests.
 */
export function describeStartUpFailure(
  testRunner: ParityTestRunner,
  outcome: IChildProcessOutcome,
): string | null {
  const { exitCode, output } = outcome;
  if (exitCode === 0) {
    return null;
  }
  if (exitCode === null) {
    return `it was ended by ${outcome.signal ?? 'a signal'}: ${toOutputTail(output)}`;
  }
  return testRunner === ParityTestRunner.pytest
    ? describePytestStartUpFailure(exitCode, output)
    : describeGoStartUpFailure(exitCode, output);
}

/**
 * Reads a non-zero pytest exit code.
 *
 * @param exitCode - the code, not `0`.
 * @param output - what pytest printed.
 * @returns the reason for a start-up exit code, else `null`.
 */
function describePytestStartUpFailure(exitCode: number, output: string): string | null {
  const meaning = pytestStartUpExitCodes[exitCode];
  return meaning === undefined
    ? null
    : `it exited ${String(exitCode)} (${meaning}): ${toOutputTail(output)}`;
}

/**
 * Reads a non-zero `go test` exit code, which is `1` for a failing test and a broken build alike.
 *
 * @param exitCode - the code, not `0`.
 * @param output - what `go test` printed.
 * @returns the reason when a package could not be built or set up, or no test is named as failing;
 *   else `null`.
 */
function describeGoStartUpFailure(exitCode: number, output: string): string | null {
  const isBroken = goStartUpFailureMarkers.some((marker) => output.includes(marker));
  if (!isBroken && listFailingTests(ParityTestRunner.goTest, output).length > 0) {
    return null;
  }
  return `it exited ${String(exitCode)} before its tests ran: ${toOutputTail(output)}`;
}

/**
 * Check 1's run on the mock: reads the suite's outcomes on the new SDK into differences.
 *
 * @param suite - the target's suite, whose wire commands the outcomes are of.
 * @param outcomes - one per wire command, in order.
 * @param failingOnBaseline - tests that fail on the baseline SDK too: not a regression, so never a
 *   difference.
 * @returns one difference per failing test each command names outside `failingOnBaseline`, or one
 *   for a command that failed naming none (a build failure, a crash); empty when every command
 *   exited `0`.
 */
export function listRunDifferences(
  suite: IParitySuite,
  outcomes: readonly IChildProcessOutcome[],
  failingOnBaseline: readonly string[],
): IParityDifference[] {
  return outcomes.flatMap((outcome, index) => {
    if (outcome.exitCode === 0) {
      return [];
    }
    const failingTests = listFailingTests(suite.testRunner, outcome.output);
    if (failingTests.length > 0) {
      return failingTests
        .filter((test) => !failingOnBaseline.includes(test))
        .map((test) => ({
          check: ParityCheckKind.compiledTests,
          subject: test,
          detail: 'the baseline test fails against the new SDK on the mock',
        }));
    }
    const command = suite.wireCommands[index]?.command ?? 'a suite command';
    return [
      {
        check: ParityCheckKind.compiledTests,
        subject: 'the baseline tests',
        detail: `${command} exited ${String(outcome.exitCode)} against the new SDK with no failing test named: ${toOutputTail(outcome.output)}`,
      },
    ];
  });
}

/**
 * Lists the tests that fail on both SDKs: a failure the baseline already had is no regression, so
 * it is listed in the result (`failingOnBaseline`) and never reported as a difference.
 *
 * @param suite - the target's suite.
 * @param baselineOutcomes - the baseline SDK's run, one outcome per wire command.
 * @param headOutcomes - the new SDK's run, one outcome per wire command.
 * @returns each test failing in both runs, once, in the new SDK's order.
 */
export function listFailingOnBoth(
  suite: IParitySuite,
  baselineOutcomes: readonly IChildProcessOutcome[],
  headOutcomes: readonly IChildProcessOutcome[],
): string[] {
  const listAll = (outcomes: readonly IChildProcessOutcome[]): string[] =>
    outcomes.flatMap(({ output }) => listFailingTests(suite.testRunner, output));
  const baselineFailing = new Set(listAll(baselineOutcomes));
  return [...new Set(listAll(headOutcomes))].filter((test) => baselineFailing.has(test));
}
