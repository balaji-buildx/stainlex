import { DomainException } from '@stainlex/diagnostics';

/**
 * Raised when integration cannot resume from a conflict review (F37, M6 design §3.2.4): the review
 * is not merged yet and `--resume` asked for it, or the integrated branch cannot fast-forward to the
 * merged review.
 *
 * @remarks
 * Stainlex-own, UNCONFIRMED against Stainless. Exit `1`: a repository state the user can act on
 * (merge the review, or merge the integrated branch into it), not invalid usage. Nothing has moved
 * when it is raised.
 */
export class ConflictReviewNotResumableException extends DomainException {
  readonly code = 'conflictReviewNotResumable';

  readonly exitCode = 1;

  /**
   * @param repositoryPath - the SDK repository.
   * @param reason - why it cannot resume, worded for the user and ending without a full stop.
   */
  constructor(
    readonly repositoryPath: string,
    reason: string,
  ) {
    super(`Cannot resume integration in ${repositoryPath}: ${reason}.`, [repositoryPath]);
  }
}
