/**
 * What one SDK tree's suite run gets, or why its SDK cannot be pinned to that run.
 */
export interface IParityTreeEnvironment {
  /** The variables only this tree's run gets, such as its `PYTHONPATH`. Empty when none. */
  readonly environment: Readonly<Record<string, string>>;
  /**
   * Why the tree's own SDK cannot be pinned to its run, in words with no path or timing, so it can
   * go into `parity-result.json`; `null` when it can.
   */
  readonly failure: string | null;
  /** What the import guard saw (paths, its output), for an exception's message. Empty when it passed. */
  readonly evidence: string;
}
