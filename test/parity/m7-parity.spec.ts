import { ParityCheckKind } from '@stainlex/migrate';
import { describe, expect, it } from 'vitest';

import { FixtureLanguage } from './enums/fixture-language.enum.js';
import { fixtureMatrix } from './fixture-matrix.js';
import type { ITypescriptParityOutcome } from './interfaces/i-typescript-parity-outcome.js';
import { typescriptParityExpectations } from './typescript-parity-expectations.js';
import { typescriptParityInputs } from './typescript-parity-inputs.js';
import { TypescriptParityRun } from './typescript-parity-run.js';

/** A build, the writer check's model and the compile step: a few minutes at most under load. */
const fixtureTimeoutMs = 900_000;

/** The three checks, in order, as the expectations count their differences. */
const checkOrder: readonly ParityCheckKind[] = [
  ParityCheckKind.compiledTests,
  ParityCheckKind.surface,
  ParityCheckKind.wire,
];

/**
 * Counts an outcome's differences per check, in check order.
 *
 * @param outcome - the run's outcome.
 * @returns one count per check, or none when the build refused.
 */
function countDifferences(outcome: ITypescriptParityOutcome): number[] {
  const { result } = outcome;
  if (result === null) {
    return [];
  }
  return checkOrder.map((kind) => result.differences.filter(({ check }) => check === kind).length);
}

/**
 * The M7 parity proof for TypeScript (task 633): the task-631 parity runner over every TypeScript row
 * of the fixture matrix, run by `pnpm test:parity`.
 *
 * Each fixture's `it` builds the new SDK from the pinned config and spec with the built CLI. A build
 * that refuses is recorded with its refusing codes. A written SDK is compared against the fixture's
 * baseline by the runner: check 1's compile step through the TypeScript writer check, check 2, and
 * check 3, which needs a suite stainlex does not have for TypeScript. The result is written to
 * `test/parity/results/typescript/<fixture>/` (git-ignored) and held to the recorded verdict.
 */
describe('M7 parity proof: TypeScript (task 633)', () => {
  it('has inputs and a recorded verdict for exactly the TypeScript rows of the fixture matrix', () => {
    const typescriptRows = fixtureMatrix
      .filter(({ language }) => language === FixtureLanguage.typescript)
      .map(({ id }) => id);

    expect(typescriptParityInputs.map(({ fixtureId }) => fixtureId)).toEqual(typescriptRows);
    expect(typescriptParityExpectations.map(({ fixtureId }) => fixtureId)).toEqual(typescriptRows);
  });

  for (const input of typescriptParityInputs) {
    it(
      `typescript: ${input.fixtureId}`,
      async () => {
        const expectation = typescriptParityExpectations.find(
          ({ fixtureId }) => fixtureId === input.fixtureId,
        );

        const outcome = await new TypescriptParityRun(input).run();

        expect(
          (outcome.refusal?.refusingCodes ?? []).map(({ code, count }) => ({ code, count })),
        ).toEqual(expectation?.refusingCodes);
        expect(outcome.result?.checks.map(({ status }) => status) ?? []).toEqual(
          expectation?.checkStatuses,
        );
        expect(countDifferences(outcome)).toEqual(expectation?.differenceCounts);
        expect(outcome.parityCodes.length).toBe(outcome.result?.differences.length ?? 0);
      },
      fixtureTimeoutMs,
    );
  }
});
