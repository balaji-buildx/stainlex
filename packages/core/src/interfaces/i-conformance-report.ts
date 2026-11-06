import type { IScenarioResult } from '@stainlex/conformance';

/**
 * How one conformance run against one target ended (F20).
 */
export interface IConformanceReport {
  /** The target that was run. */
  target: string;
  /**
   * One result per scenario run, in the scenarios' path order, then one failed result per requested
   * id that no scenario has, in the order requested.
   */
  results: IScenarioResult[];
  /** Whether any result failed. */
  isFailing: boolean;
}
