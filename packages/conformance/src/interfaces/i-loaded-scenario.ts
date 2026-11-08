import type { ContractRow } from '../enums/contract-row.enum.js';
import type { IScenario } from './i-scenario.js';

/**
 * A scenario that parsed, matched the schema and passed the loader's cross-checks.
 */
export interface ILoadedScenario {
  /** The folder it sits in. */
  row: ContractRow;
  /** Its file name without `.yml`, unique across every row. */
  id: string;
  /**
   * Its path relative to the repository, `/`-separated: the path its errors name, and the order
   * scenarios are loaded and run in.
   */
  path: string;
  /** The scenario itself. */
  scenario: IScenario;
}
