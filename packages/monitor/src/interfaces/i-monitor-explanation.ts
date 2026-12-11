import type { ICheckExplanation } from './i-check-explanation.js';

/**
 * What `monitor explain` says about a run report (F48, appendix D.2, design §12).
 */
export interface IMonitorExplanation {
  /** One explanation per failed check, in the report's order. */
  checks: ICheckExplanation[];
}
