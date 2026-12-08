import type { IRenderedArgument } from '@stainlex/writer-kit';

/**
 * The text of a README example that sets one option on the client and on a single request.
 */
export interface IReadmeOptionExampleText {
  /** The options the client's construction sets, beside the ones every example sets. */
  clientOptions: readonly IRenderedArgument[];
  /** The comment above the per-request call. */
  requestComment: string;
  /** The options argument of the per-request call. */
  requestOptions: string;
}
