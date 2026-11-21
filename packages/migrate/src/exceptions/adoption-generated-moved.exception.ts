import { DomainException } from '@stainlex/diagnostics';

/**
 * Raised when a rollback after `--push` finds `generated` somewhere other than G1, on the remote or
 * in the local clone.
 *
 * @remarks
 * Exit `2`, invalid usage (F42): the revert commit has G0's tree, so committing it over a later
 * generated commit would silently undo that commit too, and moving a local branch that holds
 * unpushed commits would drop them. Nothing is committed or pushed; the user brings `generated`
 * back to G1 (or reverts by hand) and runs again.
 */
export class AdoptionGeneratedMovedException extends DomainException {
  readonly code = 'adoptionGeneratedMoved';

  readonly exitCode = 2;

  /**
   * @param ref - the ref read: the remote-tracking or the local `generated`.
   * @param tip - where it points.
   * @param adoptedGenerated - G1, where it must point for the rollback.
   */
  constructor(
    readonly ref: string,
    readonly tip: string,
    readonly adoptedGenerated: string,
  ) {
    super(
      `Cannot roll back the adoption: ${ref} is at ${tip}, not at the adoption commit ${adoptedGenerated}, so a revert to G0's tree would undo more than the adoption. Nothing was pushed. Bring it back to ${adoptedGenerated}, or revert the later commits by hand, then run the rollback again.`,
    );
  }
}
