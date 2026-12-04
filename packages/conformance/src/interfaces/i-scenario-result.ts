import type { ContractRow } from '../enums/contract-row.enum.js';
import type { ScenarioOutcomeKind } from '../enums/scenario-outcome-kind.enum.js';

/**
 * How one scenario ended against one target, and why it failed (unconfirmed name).
 */
export interface IScenarioResult {
  /** The scenario's id. */
  id: string;
  /** The fixture its SDK was built from. */
  fixture: string;
  /** The contract row it checks. */
  row: ContractRow;
  /** One of the five outcomes; `fail` exactly when `failures` is not empty (M5 task 401). */
  outcome: ScenarioOutcomeKind;
  /** One sentence per failure, in the request-log comparison's order. */
  failures: string[];
  /**
   * How many times the scenario was re-run because a gap was stall-inconclusive (up to
   * `stallRerunLimit`); absent when it ran once. The outcome and failures are the last attempt's.
   */
  rerunCount?: number;
}
