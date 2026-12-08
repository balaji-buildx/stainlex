import { DomainException } from '@stainlex/diagnostics';

import { ConflictReviewMismatchReason } from '../enums/conflict-review-mismatch-reason.enum.js';

/**
 * Raised when the clone's own conflict review branch and `origin`'s cannot be used together (ON-44,
 * ON-48): they lead back to different opening merges, so they are two different reviews; or they
 * belong to the same review but have diverged, so neither tip contains the other. Using one would
 * treat one review's resolution as the other's, or delete the other tip's commits from `origin`.
 *
 * @remarks
 * Stainlex-own, UNCONFIRMED against Stainless. Exit `1`: a repository state the user resolves, by
 * deleting the stale local review branches or by merging one tip into the other. Nothing has moved,
 * been pushed or been deleted when it is raised.
 */
export class ConflictReviewMismatchException extends DomainException {
  readonly code = 'conflictReviewMismatch';

  readonly exitCode = 1;

  /**
   * @param repositoryPath - the SDK repository.
   * @param localCommit - the local review branch's opening merge, or its tip when the two branches
   *   are one review.
   * @param remoteCommit - the same for `origin`'s review branch.
   * @param reason - whether they are different reviews, or one review whose tips diverged; it
   *   selects the message and its remedy.
   */
  constructor(
    readonly repositoryPath: string,
    readonly localCommit: string,
    readonly remoteCommit: string,
    readonly reason: ConflictReviewMismatchReason,
  ) {
    super(
      reason === ConflictReviewMismatchReason.divergedTips
        ? `The local 'integrated--merge-conflict' in ${repositoryPath} is at ${localCommit} and ` +
            `origin's is at ${remoteCommit}: both resolve the same review, but neither contains ` +
            "the other. Merge 'origin/integrated--merge-conflict' into the local branch, push " +
            'it, and run again.'
        : `The local conflict review in ${repositoryPath} was opened by ${localCommit}, but ` +
            `origin's was opened by ${remoteCommit}: they are different reviews. Fetch, then ` +
            "delete the stale local 'integrated--merge-conflict' and 'generated--merge-conflict' " +
            'branches, and run again.',
      [repositoryPath],
    );
  }
}
