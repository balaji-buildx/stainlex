import { DomainException } from '@stainlex/diagnostics';

/**
 * Raised when integration cannot continue past a conflict review (F37, M6 design §3.2.4): the
 * review is not merged yet and `--resume` asked for it, the integrated branch cannot fast-forward to
 * the merged review, a review branch is checked out, a branch named like the review is not one, the
 * integrated branch contains a resolution nothing shows as checked, or a new conflict needs a review
 * while the earlier one still waits for a `--push` run to close it (ON-45).
 *
 * @remarks
 * Stainlex-own, UNCONFIRMED against Stainless. Exit `1`: a repository state the user can act on
 * (merge the review, or merge the integrated branch into it), not invalid usage. The integrated
 * branch has not moved when it is raised, except in the last case, where the picks before the new
 * conflict have landed and passed the invariant; this build's commit on `generated` may already
 * exist. No reason asks the user to rewind the integrated branch.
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
    super(`Integration cannot continue in ${repositoryPath}: ${reason}.`, [repositoryPath]);
  }
}
