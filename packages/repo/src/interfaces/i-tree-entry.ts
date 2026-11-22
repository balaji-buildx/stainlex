/**
 * One file to place in a tree: its path and the blob that holds its bytes.
 */
export interface ITreeEntry {
  /** The repository-relative POSIX path. */
  readonly path: string;
  /** The blob's object id, already written to the object store. */
  readonly blob: string;
}
