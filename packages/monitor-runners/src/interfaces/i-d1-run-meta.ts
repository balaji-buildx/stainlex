/**
 * The `meta` a D1 statement's `run()` returns (F48, M16 appendix §A.3, facts G8): only the members the adapters read.
 *
 * @remarks
 * The names are D1's own (snake_case for `rows_written`), typed from the Workers D1 prepared-statements page.
 */
export interface ID1RunMeta {
  /** Rows the statement changed; a guarded `UPDATE` that matched nothing reports 0. */
  changes: number;
  /** Rows the statement wrote, which the free tier counts (100,000 a day). */
  rows_written: number;
}
