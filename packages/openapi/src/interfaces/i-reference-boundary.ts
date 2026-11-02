/**
 * The directory a spec's local `$ref`s are confined to (D51).
 */
export interface IReferenceBoundary {
  /** The directory's real path, lower-cased on Windows, as a local file key is. */
  directory: string;
  /**
   * Whether it is the repository that holds the root spec (the nearest ancestor with a `.git`),
   * rather than the root spec's own directory, which bounds a spec that no repository holds.
   */
  isRepository: boolean;
}
