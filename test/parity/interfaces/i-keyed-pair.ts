/** One key of two keyed lists, with its entry on each side. */
export interface IKeyedPair<T> {
  /** The key. */
  key: string;
  /** The reference side's entry; `undefined` when absent there. */
  reference: T | undefined;
  /** The generated side's entry; `undefined` when absent there. */
  generated: T | undefined;
}
