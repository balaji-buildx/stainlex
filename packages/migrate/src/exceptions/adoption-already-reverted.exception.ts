import { DomainException } from '@stainlex/diagnostics';

/**
 * Raised when a rollback after the merge finds N1's change already absent from the integrated
 * branch, though no finished signal fired.
 *
 * @remarks
 * Exit `1`: there is nothing left to revert on the integrated branch. The usual cause is that this
 * rollback's revert PR was squash-merged with a message that dropped the `Stainlex-Adoption-Revert`
 * trailer, on a forge (or `LocalGitHost`) that reports no merged state. N1 may also have been
 * reverted by hand. Nothing was committed or pushed, to `generated` either.
 */
export class AdoptionAlreadyRevertedException extends DomainException {
  readonly code = 'adoptionAlreadyReverted';

  readonly exitCode = 1;

  /**
   * @param adoptedIntegrated - N1, whose change is already gone.
   * @param integratedBranch - the integrated branch.
   */
  constructor(
    readonly adoptedIntegrated: string,
    readonly integratedBranch: string,
  ) {
    super(
      `Nothing to roll back on ${integratedBranch}: the change of the adoption commit ${adoptedIntegrated} is already gone from it, most likely because the revert landed through a squash that dropped the Stainlex-Adoption-Revert trailer. Nothing was pushed. If generated still holds the adoption, commit the last Stainless tree over it and push it as a fast-forward, as M7 design appendix §C describes.`,
    );
  }
}
