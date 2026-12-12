/**
 * The options of an R2 `list` (F48, M16 appendix §A.3, facts G9): only the members the report store sets.
 */
export interface IR2ListOptions {
  /** Lists only the keys that start with it. */
  prefix: string;
  /** The `cursor` of the previous page, to read the next; absent for the first page. */
  cursor?: string;
}
