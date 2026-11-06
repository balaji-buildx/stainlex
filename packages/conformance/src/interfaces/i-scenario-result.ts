import type { ContractRow } from '../enums/contract-row.enum.js';

/**
 * Whether one scenario passed against one target, and why not (unconfirmed name).
 */
export interface IScenarioResult {
  /** The scenario's id. */
  id: string;
  /** The fixture its SDK was built from. */
  fixture: string;
  /** The contract row it checks. */
  row: ContractRow;
  /** `true` exactly when `failures` is empty. */
  isPassed: boolean;
  /** One sentence per failure, in the request-log comparison's order. */
  failures: string[];
}
