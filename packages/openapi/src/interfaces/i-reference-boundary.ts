/**
 * The directory a spec's local `$ref`s are confined to (D51).
 */
export interface IReferenceBoundary {
  /** The directory's real path, lower-cased on Windows, as a local file key is. */
  directory: string;
  /**
   * The same directory as the root spec's own path spells it, lower-cased on Windows, before any
   * symbolic link is resolved: what a target is first judged against, without touching the disk.
   */
  lexicalDirectory: string;
  /**
   * Whether it is the repository that holds the root spec (the nearest ancestor with a `.git`),
   * rather than the root spec's own directory, which bounds a spec that no repository holds.
   */
  isRepository: boolean;
}
