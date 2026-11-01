/**
 * One open directory watch, as Node's `fs.watch` returns it, reduced to what `NodeFileWatcher`
 * uses.
 */
export interface IDirectoryWatch {
  /** Stops the watch. */
  close(): void;
  /**
   * Listens for the watch failing after it opened, such as its directory being deleted.
   *
   * @param event - always `error`.
   * @param listener - receives the failure.
   */
  on(event: 'error', listener: (error: Error) => void): unknown;
}
