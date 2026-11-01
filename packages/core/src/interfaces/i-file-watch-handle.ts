/**
 * A running watch, as `IFileWatcher.watch` returns it.
 */
export interface IFileWatchHandle {
  /** Stops the watch. No change is reported after it returns. */
  close(): void;
}
