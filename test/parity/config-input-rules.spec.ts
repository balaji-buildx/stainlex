import { join } from 'node:path';

import { beforeAll, describe, expect, it } from 'vitest';

import { configInputFixRows } from './config-input-fix-rows.js';
import {
  configInputRuleIds,
  listConfigInputRules,
  measureConfigInputRules,
  notApplicableConfigInputRules,
  notApplicableConfigInputRulesOwner,
  notApplicableConfigInputRulesReason,
  typescriptClientNamespaces,
} from './config-input-rules.js';
import { FixtureLanguage } from './enums/fixture-language.enum.js';
import { FixtureTier } from './enums/fixture-tier.enum.js';
import { fixtureMatrix } from './fixture-matrix.js';
import { goParityExpectations } from './go-parity-expectations.js';
import type { IConfigInputMeasurement } from './interfaces/i-config-input-measurement.js';
import type { IParityExpectation } from './interfaces/i-parity-expectation.js';
import type { ITypescriptParityInput } from './interfaces/i-typescript-parity-input.js';
import { repositoryRoot } from './parity-run-support.js';
import { pythonParityExpectations } from './python-parity-expectations.js';
import { typescriptParityExpectations } from './typescript-parity-expectations.js';
import { typescriptParityInputs } from './typescript-parity-inputs.js';
import { TypescriptParityRun } from './typescript-parity-run.js';

/** A build and the surface extraction of both SDKs: a minute or two under load. */
const pinTimeoutMs = 900_000;

/** Where this spec builds, apart from the parity proof's scratch, so the two run side by side. */
const scratchRoot = join(repositoryRoot, 'test/parity/.tmp/config-input-rules');

/** The Anthropic Python and Go rows, which the rules cannot read: they are counted, never claimed. */
const anthropicPythonId = 'anthropic-sdk-python-0.90.0';
const anthropicGoId = 'anthropic-sdk-go-1.31.0';

/**
 * Finds a fixture's recorded parity verdict.
 *
 * @param expectations - the language's verdicts.
 * @param fixtureId - the fixture.
 * @returns its verdict.
 * @throws Error when none is recorded, so a missing verdict never reads as `undefined`.
 */
function requireExpectation(
  expectations: readonly IParityExpectation[],
  fixtureId: string,
): IParityExpectation {
  const expectation = expectations.find((candidate) => candidate.fixtureId === fixtureId);
  if (expectation === undefined) {
    throw new Error(`no parity verdict is recorded for ${fixtureId}`);
  }
  return expectation;
}

/**
 * Finds a TypeScript fixture's parity inputs.
 *
 * @param fixtureId - the fixture.
 * @returns its inputs.
 * @throws Error when it has none.
 */
function requireInput(fixtureId: string): ITypescriptParityInput {
  const input = typescriptParityInputs.find((candidate) => candidate.fixtureId === fixtureId);
  if (input === undefined) {
    throw new Error(`no TypeScript parity input for ${fixtureId}`);
  }
  return input;
}

/** The TypeScript tier A pins: the real-config fixtures the rules are measured on. */
const typescriptTierAPins = fixtureMatrix
  .filter(({ language, tier }) => language === FixtureLanguage.typescript && tier === FixtureTier.a)
  .map(({ id }) => requireInput(id));

/**
 * The config-input rules re-measured on real configs (M7 task 640). The rules are those of
 * `anthropic-0.85.0/surface-classification.ts` that class a difference a config input: Anthropic's
 * real config is not public, so its 1021 config-input rows (M3 parity report) cannot be closed there.
 * Each rule is run alone, not first-match, over the check 2 surface diff of every TypeScript tier A
 * pin that builds, against its real config. A rule that matches a row there is a fix row, since the
 * real config is what gives the name or the shape the rule says only a real config could.
 */
describe('The config-input rules on real configs (task 640)', () => {
  it('has config-input rules to measure, and every fix row and not-applicable rule names one', () => {
    expect(configInputRuleIds.length).toBeGreaterThan(0);
    expect(configInputFixRows.filter(({ ruleId }) => !configInputRuleIds.includes(ruleId))).toEqual(
      [],
    );
    expect(
      [...notApplicableConfigInputRules.keys()].filter((id) => !configInputRuleIds.includes(id)),
    ).toEqual([]);
  });

  for (const input of typescriptTierAPins) {
    const expectation = requireExpectation(typescriptParityExpectations, input.fixtureId);
    if (expectation.refusingCodes.length > 0) {
      it(
        `${input.fixtureId} cannot be measured: its build is refused (${expectation.owner ?? 'fix rounds'})`,
        async () => {
          const { refusal } = await new TypescriptParityRun(input, scratchRoot).buildNewSdk();

          expect(refusal?.refusingCodes.map(({ code, count }) => ({ code, count }))).toEqual(
            expectation.refusingCodes,
          );
        },
        pinTimeoutMs,
      );
      continue;
    }
    const clientNamespace = typescriptClientNamespaces.get(input.fixtureId);
    if (clientNamespace === undefined) {
      throw new Error(`${input.fixtureId} builds, so its client namespace must be recorded.`);
    }
    describe(input.fixtureId, () => {
      let measurement: IConfigInputMeasurement;

      beforeAll(async () => {
        const run = new TypescriptParityRun(input, scratchRoot);
        const { specPath, refusal } = await run.buildNewSdk();
        expect(refusal, `${input.fixtureId}'s build refused`).toBeNull();
        measurement = measureConfigInputRules(
          input,
          run.newSdkDirectory,
          specPath,
          listConfigInputRules(clientNamespace),
        );
      }, pinTimeoutMs);

      it('has a surface diff to read', () => {
        expect(measurement.differenceCount).toBeGreaterThan(0);
      });

      for (const ruleId of configInputRuleIds) {
        const fixRow = configInputFixRows.find(
          (candidate) => candidate.fixtureId === input.fixtureId && candidate.ruleId === ruleId,
        );
        const notApplicableReason = notApplicableConfigInputRules.get(ruleId);
        let title = `matches 0 rows for ${ruleId} on ${input.fixtureId}`;
        if (fixRow !== undefined) {
          title = `matches only its recorded fix rows for ${ruleId} on ${input.fixtureId}`;
        } else if (notApplicableReason !== undefined) {
          title = `is not applicable for ${ruleId} on ${input.fixtureId} (${notApplicableReason}; owner ${notApplicableConfigInputRulesOwner}: ${notApplicableConfigInputRulesReason}), and matches no row`;
        }
        it(title, () => {
          const rows = measurement.matchedRowsByRule.get(ruleId) ?? [];

          expect(rows.map(({ symbol, aspect }) => `${aspect} ${symbol}`).sort()).toEqual(
            fixRow?.rows ?? [],
          );
        });
      }
    });
  }

  it('counts the Anthropic Python and Go rows without claiming them as 0', () => {
    const python = requireExpectation(pythonParityExpectations, anthropicPythonId);
    const go = requireExpectation(goParityExpectations, anthropicGoId);

    expect(python.differenceCounts[1]).toBeGreaterThan(0);
    expect(go.refusingCodes.reduce((total, { count }) => total + count, 0)).toBeGreaterThan(0);
    expect(go.differenceCounts).toEqual([]);
  });
});
