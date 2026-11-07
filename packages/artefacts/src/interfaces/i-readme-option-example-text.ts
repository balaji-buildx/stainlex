/**
 * The text of a README example that sets one option on the client and on a single request.
 */
export interface IReadmeOptionExampleText {
  /** The option lines of the client's construction, each ending in a comma. */
  clientLines: readonly string[];
  /** The comment above the per-request call. */
  requestComment: string;
  /** The options argument of the per-request call. */
  requestOptions: string;
}
