import {
  type IParityResult,
  ParityCheckKind,
  ParityCheckStatus,
  publicSurfaceChangedCode,
} from '@stainlex/migrate';

import { FixtureCheck } from './enums/fixture-check.enum.js';
import type { IParityRunOutcome } from './interfaces/i-parity-run-outcome.js';

/** Each parity check the runner reports, by the fixture-matrix check it is. */
const fixtureCheckByKind: Readonly<Record<ParityCheckKind, FixtureCheck>> = {
  [ParityCheckKind.compiledTests]: FixtureCheck.check1,
  [ParityCheckKind.surface]: FixtureCheck.check2,
  [ParityCheckKind.wire]: FixtureCheck.check3Wire,
};

/** Why a check outside the fixture's matrix row is recorded as not run. */
const outsideRowReason =
  'the fixture matrix row does not run this check (a tier C fixture has no check 3, D103 item 1)';

/**
 * Holds a parity run to the checks its fixture-matrix row runs: each other check is recorded as not
 * run with the row's reason, and its differences, with the `Parity/PublicSurfaceChanged` raised for
 * each, are dropped, so a tier C fixture is never judged on check 3.
 *
 * @remarks
 * The runner has no per-check switch: one suite run serves check 1 and check 3, so the suite still
 * runs; only check 3's comparison is left out of the verdict.
 *
 * @param result - the runner's result.
 * @param parityCodes - the codes the runner raised, in order.
 * @param checks - the row's checks.
 * @returns the outcome restricted to the row's checks; `hasParity` only when every check ran and
 *   passed, so a row with fewer than three checks never claims full parity.
 */
export function restrictToFixtureChecks(
  result: IParityResult,
  parityCodes: readonly string[],
  checks: readonly FixtureCheck[],
): IParityRunOutcome {
  const isInRow = (kind: ParityCheckKind): boolean => checks.includes(fixtureCheckByKind[kind]);
  const differences = result.differences.filter(({ check }) => isInRow(check));
  let droppedCodes = result.differences.length - differences.length;
  const keptCodes = parityCodes.filter((code) => {
    if (code === publicSurfaceChangedCode && droppedCodes > 0) {
      droppedCodes -= 1;
      return false;
    }
    return true;
  });
  const restrictedChecks = result.checks.map((outcome) =>
    isInRow(outcome.check)
      ? outcome
      : { check: outcome.check, status: ParityCheckStatus.notRun, reason: outsideRowReason },
  );
  return {
    refusal: null,
    result: {
      ...result,
      checks: restrictedChecks,
      differences,
      hasParity: restrictedChecks.every(({ status }) => status === ParityCheckStatus.passed),
    },
    parityCodes: keptCodes,
    pairingProbe: null,
  };
}
