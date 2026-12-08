/**
 * Where the walk of a local `$ref`'s path stands, step by step from the boundary down (D51).
 */
export interface IReferenceWalk {
  /** The real directory the walk has reached, inside the boundary. */
  directory: string;
  /** The path components still to follow; emptied when the walk is decided. */
  pending: string[];
  /** How many links the walk has followed. */
  hops: number;
  /** The verdict so far: `false` as soon as a step leaves the boundary. */
  isInside: boolean;
}
