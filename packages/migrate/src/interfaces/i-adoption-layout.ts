import type { AdoptionLayoutVariant } from '../enums/adoption-layout-variant.enum.js';
import type { IAdoptionLayoutSignals } from './i-adoption-layout-signals.js';

/**
 * The layout step's result: the variant, the signals it was picked from, and the stlc line.
 */
export interface IAdoptionLayout extends IAdoptionLayoutSignals {
  /** The variant the signals pick. */
  variant: AdoptionLayoutVariant;
  /**
   * For the stlc variant, the report line that says its custom-code snapshots only cross-check C0
   * (their meaning is UNCONFIRMED); `null` for every other variant.
   */
  stlcCrossCheckLine: string | null;
}
