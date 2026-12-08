import type { IAdoptionDriftClassCount } from './i-adoption-drift-class-count.js';

/**
 * The drift section of the adoption report (repo adoption §4 step 3).
 */
export interface IAdoptionReportDrift {
  /** One count per class, in `DriftClass` order, zeros included. */
  classes: readonly IAdoptionDriftClassCount[];
  /**
   * The public items, each one a sentence: every surface change, then every parity difference.
   * Empty when nothing public changed.
   */
  publicItems: readonly string[];
  /** Whether the drift touches the public surface, which blocks adoption. */
  hasPublicDrift: boolean;
}
