/**
 * One run of a watched command, with the files it read, for the watch to watch next (`lint --watch`,
 * `preview --watch`).
 */
export interface IWatchRun<TOutcome> {
  /** How the run ended. */
  outcome: TOutcome;
  /**
   * Every local file the run read or tried to read: the workspace file, the config, each root
   * spec and every file a spec's `$ref`s reached, missing or broken ones included, absolute and
   * POSIX, sorted. A remote document is left out.
   */
  inputPaths: readonly string[];
  /**
   * Whether `inputPaths` is every input: discovery returned and the spec load returned. A run that
   * stopped earlier knows only some of them.
   */
  areInputPathsComplete: boolean;
}
