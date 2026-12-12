/**
 * One R2 object's metadata, as `put` and `list` give it (F48, M16 appendix §A.3, facts G9): only the member the report
 * store reads.
 */
export interface IR2Object {
  /** The object's key. */
  key: string;
}
