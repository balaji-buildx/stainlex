import type { IClassifiedSurfaceChange } from './i-classified-surface-change.js';

/** The outcome of classifying a base surface against a head surface (F41's surface diff). */
export interface IBreakingClassification {
  /** Every change with its verdict, sorted by ordinal path. */
  changes: IClassifiedSurfaceChange[];
  /** Whether any change is `breaking`: a release made from the head would break existing callers. */
  isBreaking: boolean;
}
