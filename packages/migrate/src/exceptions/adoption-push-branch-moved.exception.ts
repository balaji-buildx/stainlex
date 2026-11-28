import { DomainException } from '@stainlex/diagnostics';

/**
 * Raised when `stainlex adopt --push` finds a branch it would push, in the scratch clone or on the
 * remote, at a commit other than the one this adoption made.
 *
 * @remarks
 * Exit `2`, invalid usage (F42). Checked before anything is pushed, so nothing lands and no PR is
 * opened. The usual causes are a `stainlex/adopt` left from an earlier or rolled-back adoption, or
 * checked out by hand to review it, and a `generated` moved in the scratch clone after step 5.
 * Pushing over either would need a force-push, which adoption never does.
 */
export class AdoptionPushBranchMovedException extends DomainException {
  readonly code = 'adoptionPushBranchMoved';

  readonly exitCode = 2;

  /**
   * @param branchName - the branch and where it was read, such as `'stainlex/adopt' on <url>`.
   * @param tip - where it is.
   * @param expectedTip - the commit this adoption pushes there (G1 or N1).
   */
  constructor(
    readonly branchName: string,
    readonly tip: string,
    readonly expectedTip: string,
  ) {
    super(
      `Cannot push the adoption: ${branchName} is at ${tip}, not at ${expectedTip}, the commit this adoption pushes there. Nothing was pushed and no PR was opened. If it is left from an earlier adoption, a rollback or a review checked out by hand, make sure nothing on it is still needed, delete it (git branch -D for a local branch, git push <remote> --delete for a remote one), delete the scratch clone and run adopt again; never force-push over it.`,
    );
  }
}
