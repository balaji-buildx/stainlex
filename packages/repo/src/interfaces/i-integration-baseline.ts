import type { ICustomCodeInvariantRequest } from './i-custom-code-invariant-request.js';

/**
 * What an integration run records before it moves anything, for the custom-code invariant: the
 * integrated tip, the generated commit it carried, and the paths a resumed review resolved.
 */
export interface IIntegrationBaseline extends Pick<
  ICustomCodeInvariantRequest,
  'previousGenerated' | 'previousIntegrated' | 'resolvedPaths'
> {
  /** Whether this run resumes or closes a merged review: the invariant then always runs. */
  readonly isClosingReview: boolean;
}
