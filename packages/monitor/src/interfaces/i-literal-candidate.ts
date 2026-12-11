/** A name and a plain value in a check file, and where they are written. */
export interface ILiteralCandidate {
  /** The header, query, form, variable or multipart part name. */
  name: string;
  /** The value as written. */
  value: string;
  /** Mapping keys and sequence indexes from the file's root to the value. */
  segments: readonly string[];
}
