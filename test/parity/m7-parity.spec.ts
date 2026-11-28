import { ParityCheckKind } from '@stainlex/migrate';
import { describe, expect, it } from 'vitest';

import { FixtureLanguage } from './enums/fixture-language.enum.js';
import { fixtureMatrix } from './fixture-matrix.js';
import type { IPythonParityOutcome } from './interfaces/i-python-parity-outcome.js';
import { pythonParityExpectations } from './python-parity-expectations.js';
import { pythonParityInputs } from './python-parity-inputs.js';
import { PythonParityRun } from './python-parity-run.js';

/** A build, a seeded venv and the checks: a few minutes at most under load. */
const pythonFixtureTimeoutMs = 900_000;

/** The three checks, in order, as the expectations count their differences. */
const pythonCheckOrder: readonly ParityCheckKind[] = [
  ParityCheckKind.compiledTests,
  ParityCheckKind.surface,
  ParityCheckKind.wire,
];

/**
 * Counts a Python outcome's differences per check, in check order.
 *
 * @param outcome - the run's outcome.
 * @returns one count per check, or none when the build refused.
 */
function countPythonDifferences(outcome: IPythonParityOutcome): number[] {
  const { result } = outcome;
  if (result === null) {
    return [];
  }
  return pythonCheckOrder.map(
    (kind) => result.differences.filter(({ check }) => check === kind).length,
  );
}

/**
 * The M7 parity proof for Python (task 634): the task-631 parity runner over every Python row of the
 * fixture matrix that a check runs on, run by `pnpm test:parity`.
 *
 * Each fixture's `it` builds the new SDK from the pinned config and spec through core's one-writer
 * Python pipeline (`stainlex build` skips the preview Python writer). A build that refuses is
 * recorded with its refusing codes. A written SDK is compared against the fixture's baseline by the
 * runner on the seeded venv. The result is written to `test/parity/results/python/<fixture>/`
 * (git-ignored) and held to the recorded verdict.
 */
describe('M7 parity proof: Python (task 634)', () => {
  it('has inputs and a recorded verdict for exactly the checked Python rows of the fixture matrix', () => {
    const pythonRows = fixtureMatrix
      .filter(({ language, checks }) => language === FixtureLanguage.python && checks.length > 0)
      .map(({ id }) => id);

    expect(pythonParityInputs.map(({ fixtureId }) => fixtureId)).toEqual(pythonRows);
    expect(pythonParityExpectations.map(({ fixtureId }) => fixtureId)).toEqual(pythonRows);
  });

  for (const input of pythonParityInputs) {
    it(
      `python: ${input.fixtureId}`,
      async () => {
        const expectation = pythonParityExpectations.find(
          ({ fixtureId }) => fixtureId === input.fixtureId,
        );

        const run = new PythonParityRun(input);
        const runBlockedBy = expectation?.runBlockedBy ?? null;
        if (runBlockedBy !== null) {
          await expect(run.run()).rejects.toThrow(runBlockedBy);
          return;
        }

        const outcome = await run.run();

        expect(
          (outcome.refusal?.refusingCodes ?? []).map(({ code, count }) => ({ code, count })),
        ).toEqual(expectation?.refusingCodes);
        expect(outcome.result?.checks.map(({ status }) => status) ?? []).toEqual(
          expectation?.checkStatuses,
        );
        expect(countPythonDifferences(outcome)).toEqual(expectation?.differenceCounts);
        expect(outcome.parityCodes.length).toBe(outcome.result?.differences.length ?? 0);
      },
      pythonFixtureTimeoutMs,
    );
  }
});
