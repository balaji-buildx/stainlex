import type { ContractRow, IScenarioResult } from '@stainlex/conformance';

/**
 * How one conformance run against one target ended (F20).
 */
export interface IConformanceReport {
  /** The target that was run. */
  target: string;
  /** One result per scenario run, in the scenarios' path order. */
  results: IScenarioResult[];
  /**
   * The audited contract rows with no passing scenario, in `ContractRow` order (MB-14). Always
   * empty on a run filtered by `--scenario`, which is not audited.
   */
  uncoveredRows: ContractRow[];
  /** Whether any result failed, or any row is uncovered. */
  isFailing: boolean;
}
