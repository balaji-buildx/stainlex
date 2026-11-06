import type { ContractRow } from '../enums/contract-row.enum.js';

/**
 * Whether one scenario passed against one target, and why not (unconfirmed name).
 */
export interface IScenarioResult {
  /** The scenario's id. */
  id: string;
  /**
   * The fixture its SDK was built from, or `null` for a requested id that no scenario has (UNCONFIRMED
   * representation, Task 18).
   */
  fixture: string | null;
  /** The contract row it checks, or `null` for a requested id that no scenario has. */
  row: ContractRow | null;
  /** `true` exactly when `failures` is empty. */
  isPassed: boolean;
  /** One sentence per failure, in the request-log comparison's order. */
  failures: string[];
}
