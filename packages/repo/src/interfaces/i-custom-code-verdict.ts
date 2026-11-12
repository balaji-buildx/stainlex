import type { IHunkFingerprint } from './i-hunk-fingerprint.js';

/**
 * What the custom-code invariant decided about each hunk that differs before and after an integration.
 */
export interface ICustomCodeVerdict {
  /** The hunks that were lost, or appeared where nothing was resolved: the Fatal's cause. */
  readonly violations: readonly IHunkFingerprint[];
  /** Missing custom hunks on a resolved path that overlap a generator hunk. */
  readonly exemptHunks: readonly IHunkFingerprint[];
  /** Missing custom hunks the generator now makes itself. */
  readonly absorbedHunks: readonly IHunkFingerprint[];
}
