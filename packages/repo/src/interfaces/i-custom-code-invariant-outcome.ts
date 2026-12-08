import type { IHunkFingerprint } from './i-hunk-fingerprint.js';

/**
 * How the custom-code invariant ended.
 */
export interface ICustomCodeInvariantOutcome {
  /** Whether the custom code is the same before and after the integration, apart from the exempt and absorbed hunks. */
  readonly isHeld: boolean;
  /** The paths where a custom hunk was lost or an unexpected one appeared, sorted; empty when it held. */
  readonly changedPaths: readonly string[];
  /** Custom hunks on a resolved path that overlap a generator hunk and were not carried unchanged: listed, and exempt. */
  readonly exemptHunks: readonly IHunkFingerprint[];
  /** Custom hunks the generator now produces itself (ON-40): listed, and no Fatal. */
  readonly absorbedHunks: readonly IHunkFingerprint[];
}
