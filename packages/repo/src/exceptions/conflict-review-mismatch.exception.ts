import { DomainException } from '@stainlex/diagnostics';

/**
 * Raised when the clone's own conflict review and `origin`'s are two different reviews: their
 * branches lead back to different opening merges (ON-44). Using them together would treat one
 * review's resolution as the other's, skipping a generated commit or deleting an open review.
 *
 * @remarks
 * Stainlex-own, UNCONFIRMED against Stainless. Exit `1`: a repository state the user resolves,
 * usually by fetching and deleting the stale local review branches. Nothing has moved, been pushed or
 * been deleted when it is raised.
 */
export class ConflictReviewMismatchException extends DomainException {
  readonly code = 'conflictReviewMismatch';

  readonly exitCode = 1;

  /**
   * @param repositoryPath - the SDK repository.
   * @param localOpeningMerge - the opening merge the local review branch leads back to.
   * @param remoteOpeningMerge - the opening merge `origin`'s review branch leads back to.
   */
  constructor(
    readonly repositoryPath: string,
    readonly localOpeningMerge: string,
    readonly remoteOpeningMerge: string,
  ) {
    super(
      `The local conflict review in ${repositoryPath} was opened by ${localOpeningMerge}, but ` +
        `origin's was opened by ${remoteOpeningMerge}: they are different reviews. Fetch, then ` +
        "delete the stale local 'integrated--merge-conflict' and 'generated--merge-conflict' " +
        'branches, and run again.',
      [repositoryPath],
    );
  }
}
