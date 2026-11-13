import { ScenarioOutcomeKind } from '@stainlex/core';

/**
 * The word that starts a scenario's line in `stainlex conformance`'s pretty output, per outcome
 * (F42, M5 task 401). `PASS` and `FAIL` are the MB-14 words; the other three are unconfirmed.
 */
export const scenarioVerdicts: Readonly<Record<ScenarioOutcomeKind, string>> = {
  [ScenarioOutcomeKind.pass]: 'PASS',
  [ScenarioOutcomeKind.fail]: 'FAIL',
  [ScenarioOutcomeKind.divergence]: 'DIVERGENCE',
  [ScenarioOutcomeKind.notApplicable]: 'NOT-APPLICABLE',
  [ScenarioOutcomeKind.notWritten]: 'NOT-WRITTEN',
};
