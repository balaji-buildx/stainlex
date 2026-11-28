/**
 * One group of `api.md`: a heading with the types and methods listed under it (F34).
 */
export interface IApiMdGroup {
  /** The resource's snake_case names from the top, such as `['messages', 'batches']`, or `['$shared']`. */
  path: readonly string[];
  /** The heading's text, for example `Batches`. */
  heading: string;
  /** The heading's depth: 1 for a top-level resource, 2 for its sub-resource, and so on. */
  depth: number;
  /** The `Types:` list entries, each already written as a link to the file that declares it. */
  typeLines: readonly string[];
  /** The `Methods:` list entries, each already written. */
  methodLines: readonly string[];
}
