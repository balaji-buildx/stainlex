import { DomainException } from '@stainlex/diagnostics';

/**
 * Raised when a rollback after `--push` finds `generated`, on the remote or in the local clone,
 * at a commit that is neither G1 (or behind it) nor this rollback's own revert commit.
 *
 * @remarks
 * Exit `2`, invalid usage (F42): the revert commit has G0's tree, so committing it over a later
 * generated commit would silently undo that commit too, and moving a local branch that holds
 * unpushed commits would drop them. Nothing is committed or pushed. The way on is always forward:
 * a commit on top that undoes the adoption, pushed as a fast-forward, never moving a branch back.
 */
export class AdoptionGeneratedMovedException extends DomainException {
  readonly code = 'adoptionGeneratedMoved';

  readonly exitCode = 2;

  /**
   * @param ref - the ref read: the remote-tracking or the local `generated`.
   * @param tip - where it points.
   * @param adoptedGenerated - G1, the adoption commit the rollback reverts.
   */
  constructor(
    readonly ref: string,
    readonly tip: string,
    readonly adoptedGenerated: string,
  ) {
    super(
      `Cannot roll back the adoption: ${ref} is at ${tip}, which is neither the adoption commit ${adoptedGenerated} nor this rollback's revert of it, so a revert to G0's tree would undo more than the adoption. Nothing was pushed. Undo the adoption by hand with a new commit on top of ${tip} and push it as a fast-forward; never move the branch back, which would need a force-push.`,
    );
  }
}
