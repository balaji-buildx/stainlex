import type { IScenarioResult } from '@stainlex/conformance';

/**
 * How one conformance run against one target ended (F20).
 */
export interface IConformanceReport {
  /** The target that was run. */
  target: string;
  /** One result per scenario run, in the scenarios' path order. */
  results: IScenarioResult[];
  /** The requested ids no scenario has, deduplicated, in the order asked (OD-15). */
  unknownScenarioIds: string[];
  /** Whether any result failed, or any requested id is unknown. */
  isFailing: boolean;
}
