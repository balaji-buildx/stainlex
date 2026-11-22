import type { IReviewRequest } from '@stainlex/repo';

/**
 * What `stainlex adopt --push` published (M7 design §3.3 step 9).
 */
export interface IAdoptionPush {
  /** The URL pushed to: the adopted repository's `origin`, as configured. */
  remoteUrl: string;
  /** The branches pushed, in one atomic fast-forward push, in push order. */
  pushedBranches: readonly string[];
  /**
   * The adoption PR from `stainlex/adopt` into the integrated branch; `null` on a conflict, whose
   * one review the caller opens through `AdoptionIntegrationService.requestConflictReview`.
   */
  reviewRequest: IReviewRequest | null;
}
