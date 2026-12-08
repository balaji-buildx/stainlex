import { DomainException } from '@stainlex/diagnostics';

/**
 * Raised when a rollback after the merge finds `stainlex/revert-adopt`, on the remote or locally,
 * at a commit that is not this adoption's own revert of N1.
 *
 * @remarks
 * Exit `2`, invalid usage (F42): the branch belongs to something else, so pushing over it would
 * need a force, and reusing it would propose the wrong change. Nothing is committed or pushed; the
 * user deletes or renames that branch and runs the rollback again.
 */
export class AdoptionRevertBranchTakenException extends DomainException {
  readonly code = 'adoptionRevertBranchTaken';

  readonly exitCode = 2;

  /**
   * @param ref - the ref read: the remote-tracking or the local revert branch.
   * @param tip - where it points.
   */
  constructor(
    readonly ref: string,
    readonly tip: string,
  ) {
    super(
      `Cannot roll back the adoption: ${ref} is at ${tip}, which is not this adoption's revert. Nothing was pushed. Delete or rename that branch, locally and on the remote, then run the rollback again.`,
    );
  }
}
