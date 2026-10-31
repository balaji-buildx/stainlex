/**
 * A subtree of a later root that the combined document keeps.
 */
export interface IKeptSubtree {
  /** The RFC 6901 pointer of the subtree in the root it was written in. */
  rootPointer: string;
  /** The RFC 6901 pointer it has in the combined document, which differs only for a tag. */
  combinedPointer: string;
}
