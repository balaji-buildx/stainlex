/**
 * What a run's reported paths are made relative to, and which absolute paths its messages may name.
 *
 * @remarks
 * Built by `WorkspaceRelativePathService`: from the start directory when a run begins, then from
 * the discovered workspace.
 */
export interface IRelativePathScope {
  /** The workspace root, absolute and POSIX; the start directory until discovery returns. */
  rootDirectory: string;
  /**
   * The workspace's own absolute POSIX paths (the workspace file, the config, the specs and the
   * output paths), which a message may name. Empty until discovery returns.
   */
  knownPaths: readonly string[];
}
