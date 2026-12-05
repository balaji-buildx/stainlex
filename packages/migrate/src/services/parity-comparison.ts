import { mkdir, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';

import { parityCheckNumbers } from '../constants/adoption-drift.constant.js';
import { ParityCheckKind } from '../enums/parity-check-kind.enum.js';
import { ParityCheckStatus } from '../enums/parity-check-status.enum.js';
import type { IParityCheckOutcome } from '../interfaces/i-parity-check-outcome.js';
import type { IParityComparison } from '../interfaces/i-parity-comparison.js';
import type { IParityCompileFindings } from '../interfaces/i-parity-compile-findings.js';
import type { IParityDifference } from '../interfaces/i-parity-difference.js';
import type { IParityResult } from '../interfaces/i-parity-result.js';

/**
 * Gives a check's outcome from what it found.
 *
 * @param check - the check, which ran.
 * @param differences - what it found.
 * @returns `failed` when it found anything, else `passed`.
 */
export function toCheckOutcome(
  check: ParityCheckKind,
  differences: readonly IParityDifference[],
): IParityCheckOutcome {
  const status = differences.length > 0 ? ParityCheckStatus.failed : ParityCheckStatus.passed;
  return { check, status, reason: null };
}

/**
 * Gives the outcome of a check that did not run.
 *
 * @param check - the check.
 * @param reason - why, ending without a full stop.
 * @returns the outcome.
 */
export function toNotRunOutcome(check: ParityCheckKind, reason: string): IParityCheckOutcome {
  return { check, status: ParityCheckStatus.notRun, reason };
}

/**
 * Orders two entries by their check's number; a stable sort keeps each check's own order.
 *
 * @param left - one outcome or difference.
 * @param right - the other.
 * @returns a negative number when `left`'s check comes first.
 */
function compareCheckOrder(
  left: Pick<IParityDifference, 'check'>,
  right: Pick<IParityDifference, 'check'>,
): number {
  return parityCheckNumbers[left.check] - parityCheckNumbers[right.check];
}

/**
 * Joins the parts of a comparison into check order (1, 2, 3), keeping each check's own order.
 *
 * @param parts - comparisons of some of the checks each.
 * @returns one comparison; the checked files are the first part's that has any, and the tests
 *   failing on the baseline every part's.
 */
export function joinComparisons(parts: readonly IParityComparison[]): IParityComparison {
  return {
    checks: parts.flatMap(({ checks }) => checks).sort(compareCheckOrder),
    differences: parts.flatMap(({ differences }) => differences).sort(compareCheckOrder),
    checkedFiles: parts.find(({ checkedFiles }) => checkedFiles.length > 0)?.checkedFiles ?? [],
    failingOnBaseline: parts.flatMap(({ failingOnBaseline }) => failingOnBaseline),
  };
}

/**
 * Turns each check that did not run into a difference, for `adopt`, which must fail toward public
 * drift: a check that did not run proves nothing.
 *
 * @param checks - the checks' outcomes.
 * @returns one difference per check that did not run, in check order.
 */
export function toNotRunDifferences(checks: readonly IParityCheckOutcome[]): IParityDifference[] {
  return checks
    .filter(({ status }) => status === ParityCheckStatus.notRun)
    .map(({ check, reason }) => ({
      check,
      subject: 'the parity check',
      detail: `it did not run, so it proves nothing: ${reason ?? 'no reason was given'}`,
    }));
}

/**
 * Says whether a comparison proves parity.
 *
 * @param comparison - the comparison.
 * @returns `true` when every check ran and passed.
 */
export function hasParity(comparison: IParityComparison): boolean {
  return comparison.checks.every(({ status }) => status === ParityCheckStatus.passed);
}

/**
 * Writes `parity-result.json`: the result as JSON, two-space indented, LF, with a final newline and
 * no timestamp, so the same run writes the same bytes.
 *
 * @param path - where it goes; its directory is created when missing.
 * @param result - the result.
 */
export async function writeParityResult(path: string, result: IParityResult): Promise<void> {
  await mkdir(dirname(path), { recursive: true });
  await writeFile(path, `${JSON.stringify(result, null, 2)}\n`, 'utf8');
}

/**
 * Builds checks 1 and 3 for a new SDK whose package cannot be pinned to its suite run (its import
 * guard failed): check 1's finding, since the baseline's tests cannot run against it, and check 3
 * not run. A head failure is never raised (output parity §7 note).
 *
 * @param failure - why, in words with no path or timing.
 * @returns the two checks' outcomes and one difference.
 */
export function toUnpinnedHeadComparison(failure: string): Omit<IParityComparison, 'checkedFiles'> {
  const differences: IParityDifference[] = [
    {
      check: ParityCheckKind.compiledTests,
      subject: "the new SDK's package",
      detail: `the baseline's tests cannot run against it: ${failure}`,
    },
  ];
  return {
    checks: [
      toCheckOutcome(ParityCheckKind.compiledTests, differences),
      toNotRunOutcome(ParityCheckKind.wire, "the new SDK's package cannot be pinned to its run"),
    ],
    differences,
    failingOnBaseline: [],
  };
}

/**
 * Builds checks 1 and 3 once check 1's compile step failed: check 1 failed with what it found, and
 * check 3 not run, since the baseline's tests cannot build against the new SDK (output parity §7
 * note, task 631).
 *
 * @param findings - the compile step's findings, with at least one difference.
 * @returns the two checks' outcomes, the differences and the files failing on the baseline.
 */
export function toCompileFailedComparison({
  differences,
  failingOnBaseline,
}: IParityCompileFindings): Omit<IParityComparison, 'checkedFiles'> {
  return {
    checks: [
      toCheckOutcome(ParityCheckKind.compiledTests, differences),
      toNotRunOutcome(
        ParityCheckKind.wire,
        "check 1's compile step failed, so the baseline's tests cannot run",
      ),
    ],
    differences,
    failingOnBaseline,
  };
}

/**
 * Builds checks 1 and 3 for a target whose suite runs on the baseline's installed test toolchain
 * (TypeScript) when its compile step passed but no toolchain was given: neither counts as a pass,
 * because the baseline's tests never ran on the mock, so neither run nor recording exists. A
 * stainlex rule (output parity §7 notes, task 633 and the TypeScript suite route).
 *
 * @param target - the target.
 * @returns both checks not run, with the reason, and no difference.
 */
export function toCompiledOnlyComparison(target: string): Omit<IParityComparison, 'checkedFiles'> {
  const reason = `check 1's compile step passed, but no test toolchain was given to run a ${target} baseline's tests on the mock`;
  return {
    checks: [
      toNotRunOutcome(ParityCheckKind.compiledTests, reason),
      toNotRunOutcome(ParityCheckKind.wire, reason),
    ],
    differences: [],
    failingOnBaseline: [],
  };
}
