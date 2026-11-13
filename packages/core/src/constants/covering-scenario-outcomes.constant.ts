import { ScenarioOutcomeKind } from '@stainlex/conformance';

/**
 * The outcomes that cover a contract row and count as passed: the scenario met the expectation that
 * applies to the target, its own or a selected divergence's (M5 task 401).
 */
export const coveringScenarioOutcomes: ReadonlySet<ScenarioOutcomeKind> = new Set([
  ScenarioOutcomeKind.pass,
  ScenarioOutcomeKind.divergence,
]);
