/**
 * One directory `NodeFileWatcher` watches, and what it watches it for.
 */
export interface IDirectoryWatchTarget {
  /** The entry names that matter, or `null` for every entry when the directory itself was asked for. */
  names: Set<string> | null;
  /**
   * Whether it holds a watched path that exists: a real input, or the directory itself. An
   * unreadable directory without one (an ancestor searched only for a workspace file) is skipped.
   */
  holdsExistingPath: boolean;
}
