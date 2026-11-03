/**
 * A node of the spec a diagnostic points at.
 */
export interface IBenchmarkSpecNodeLocation {
  /** The node's JSON Pointer, for example `/paths/~1accounts/post`. */
  jsonPointer: string;
}
