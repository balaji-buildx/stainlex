/** A position in a JSON file, 1-based, as a diagnostic's config location wants it. */
export interface IJsonPosition {
  /** The line, from 1. */
  readonly line: number;
  /** The column, from 1. */
  readonly column: number;
}

/** The route to a value in a JSON file: object keys and array indices, outermost first. */
export type ReleaseJsonPath = ReadonlyArray<string | number>;
