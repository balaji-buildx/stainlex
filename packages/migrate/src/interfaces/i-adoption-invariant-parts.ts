import type { CustomCodeInvariantService, GitRepositoryService } from '@stainlex/repo';

/**
 * The services `AdoptionInvariantService` checks step 6 with, in the scratch clone.
 */
export interface IAdoptionInvariantParts {
  /** Fingerprints the hunks of `diff(G0, G1)` and `diff(N0, N1)`, and resets the two branches. */
  gitRepositoryService: GitRepositoryService;
  /** M6's custom-code invariant, which compares C0 = diff(G0, N0) with C1 = diff(G1, N1). */
  customCodeInvariantService: CustomCodeInvariantService;
}
