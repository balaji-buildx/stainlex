/**
 * One key of two keyed lists, with its entry on each side.
 */
export interface ISdkDiffPair<T> {
  /** The key. */
  key: string;
  /** The base side's entry; `undefined` when absent there. */
  base: T | undefined;
  /** The head side's entry; `undefined` when absent there. */
  head: T | undefined;
}
