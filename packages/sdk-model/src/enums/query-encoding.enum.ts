/**
 * How a query parameter's array or object value is written into the query string: the encodings
 * Stainless's defaults produce (`query_settings.array_format: comma`, `nested_format: brackets`;
 * F19).
 */
export enum QueryEncoding {
  /** An array as one comma-separated value: `ids=a,b`. */
  comma = 'comma',
  /** A nested object as one bracketed key per member: `metadata[key]=value`. */
  brackets = 'brackets',
}
