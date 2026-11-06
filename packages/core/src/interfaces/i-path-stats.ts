/**
 * What `NodeFileWatcher` needs to know about an existing path.
 */
export interface IPathStats {
  /** @returns whether the path is a directory. */
  isDirectory(): boolean;
}
