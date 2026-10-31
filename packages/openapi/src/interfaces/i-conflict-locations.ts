import type { ISpecLocation } from '@stainlex/diagnostics';

/**
 * Where two definitions of one component sit, and where the finding about them points.
 */
export interface IConflictLocations {
  /** Where the definition that is used sits. */
  first: ISpecLocation | null;
  /** Where the differing definition sits. */
  second: ISpecLocation | null;
  /** Where the finding points. */
  reported: ISpecLocation | null;
}
