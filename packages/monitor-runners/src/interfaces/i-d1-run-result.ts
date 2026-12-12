import type { ID1RunMeta } from './i-d1-run-meta.js';

/**
 * What a D1 statement's `run()` resolves to (F48, M16 appendix §A.3, facts G8): only the member the adapters read.
 */
export interface ID1RunResult {
  /** The counts of the run. */
  meta: ID1RunMeta;
}
