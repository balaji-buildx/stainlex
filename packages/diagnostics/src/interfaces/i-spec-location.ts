/**
 * A position inside the OpenAPI spec that a diagnostic is about.
 */
export interface ISpecLocation {
  /** The spec file, as a POSIX path. */
  file: string;
  /** 1-based line number. */
  line: number;
  /** 1-based column number. */
  column: number;
  /** The RFC 6901 JSON pointer to the node, for example `/paths/~1users/get`. */
  jsonPointer: string;
}
