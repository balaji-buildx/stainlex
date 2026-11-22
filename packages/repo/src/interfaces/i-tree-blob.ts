/**
 * A regular file in a commit's tree, as `ls-tree` lists it: its mode and its blob.
 */
export interface ITreeBlob {
  /** `100644`, or `100755` for an executable file. */
  readonly mode: string;
  /** The blob's object id. */
  readonly objectId: string;
}
