/**
 * The `meta` a D1 statement's `run()` returns (F48, M16 appendix §A.3, facts G8): only the member the adapters read.
 */
export interface ID1RunMeta {
  /** Rows the statement changed; a guarded `UPDATE` that matched nothing reports 0. */
  changes: number;
}
