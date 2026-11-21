import type { IHunkFingerprint } from '@stainlex/repo';

/**
 * Step 6 of `stainlex adopt`: whether the integrated branch moved by exactly the drift and the
 * custom code is unchanged (repo adoption §4 step 6).
 */
export interface IAdoptionInvariant {
  /** Whether both checks held; when not, both local branches are back at G0 and N0. */
  isHeld: boolean;
  /** The paths where `diff(N0, N1)` differs from D = diff(G0, G1), sorted; empty when it held. */
  driftMismatchPaths: readonly string[];
  /** The paths where C1 = diff(G1, N1) differs from C0 = diff(G0, N0), sorted; empty when it held. */
  customCodeChangedPaths: readonly string[];
  /**
   * Hunks on a resolved path that were not carried unchanged: drift hunks from the first check
   * and custom hunks near a drift hunk from the second. Listed, and exempt.
   */
  exemptHunks: readonly IHunkFingerprint[];
  /** Custom hunks of C0 that G1 now makes itself, such as a released version T1 carries: listed, and no Fatal. */
  absorbedHunks: readonly IHunkFingerprint[];
}
