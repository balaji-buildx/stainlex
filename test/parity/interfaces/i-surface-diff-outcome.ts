import type { IClassifiedSurfaceDifference } from './i-classified-surface-difference.js';
import type { ISurfaceChecklistRow } from './i-surface-checklist-row.js';

/** One measurement of output parity check 2, which both of its cases read. */
export interface ISurfaceDiffOutcome {
  /** The classed differences, sorted. */
  differences: IClassifiedSurfaceDifference[];
  /** The structural checklist's six rows. */
  checklist: ISurfaceChecklistRow[];
}
