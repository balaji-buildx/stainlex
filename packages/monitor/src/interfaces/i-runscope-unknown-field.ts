/**
 * A key the reader found on a Runscope record that the interfaces do not list, kept for the import report.
 */
export interface IRunscopeUnknownField {
  /** The file path (or API route) the record came from. */
  source: string;
  /** The RFC 6901 JSON Pointer to the key from the document root, for example `/0/steps/2/retries`. */
  pointer: string;
}
