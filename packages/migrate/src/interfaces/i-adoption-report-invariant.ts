/**
 * The invariant section of the adoption report (repo adoption §4 step 6).
 */
export interface IAdoptionReportInvariant {
  /** Whether both checks held. */
  isHeld: boolean;
  /** The paths where the integrated branch moved by more or less than the drift, sorted. */
  driftMismatchPaths: readonly string[];
  /** The paths where the custom code changed, sorted. */
  customCodeChangedPaths: readonly string[];
  /** How many hunks on a resolved path were exempt from the checks. */
  exemptHunkCount: number;
  /** How many custom hunks the regenerated tree now makes itself. */
  absorbedHunkCount: number;
}
