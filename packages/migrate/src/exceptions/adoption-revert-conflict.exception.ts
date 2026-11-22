import { DomainException } from '@stainlex/diagnostics';

/**
 * Raised when a rollback after the merge cannot revert N1 onto the integrated branch, because a
 * later commit edited the same lines.
 *
 * @remarks
 * Exit `1`: the repository is valid, but the revert needs a person (P5: a conflict in custom code is
 * never settled by stainlex). Nothing was committed or pushed, on `generated` either.
 */
export class AdoptionRevertConflictException extends DomainException {
  readonly code = 'adoptionRevertConflict';

  readonly exitCode = 1;

  /**
   * @param adoptedIntegrated - N1, the adoption commit that would be reverted.
   * @param integratedBranch - the integrated branch it was reverted onto.
   */
  constructor(
    readonly adoptedIntegrated: string,
    readonly integratedBranch: string,
  ) {
    super(
      `Cannot roll back the adoption: reverting ${adoptedIntegrated} conflicts with later commits on ${integratedBranch}. Nothing was pushed, to generated either. Run 'git revert ${adoptedIntegrated}' on ${integratedBranch} by hand and resolve the conflict, then commit the last Stainless tree over the adoption commit on generated and push it as a fast-forward, as M7 design appendix §C describes.`,
    );
  }
}
