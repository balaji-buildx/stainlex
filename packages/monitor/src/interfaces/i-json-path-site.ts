/** A JSONPath written in a check file, and where. */
export interface IJsonPathSite {
  /** The path as written; `undefined` when the assertion or extraction has none. */
  jsonPath: string | undefined;
  /** Mapping keys and sequence indexes from the file's root to the `path` key. */
  segments: readonly string[];
}
