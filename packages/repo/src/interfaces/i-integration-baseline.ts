import type { ICustomCodeInvariantRequest } from './i-custom-code-invariant-request.js';

/**
 * What an integration run records before it moves anything, for the custom-code invariant: the
 * integrated tip, the generated commit it carried, the paths a resumed review resolved, and whether
 * that review is a post-merge vetting one.
 */
export type IIntegrationBaseline = Pick<
  ICustomCodeInvariantRequest,
  | 'previousGenerated'
  | 'previousIntegrated'
  | 'resolvedPaths'
  | 'isClosingReview'
  | 'isAcceptingCustomOnlyHunks'
>;
