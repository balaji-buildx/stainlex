import type { IAdoptionInputPinning } from './i-adoption-input-pinning.js';
import type { IAdoptionLayout } from './i-adoption-layout.js';
import type { IAdoptionPreconditions } from './i-adoption-preconditions.js';

/**
 * The step results of one `stainlex adopt` run, which the adoption report renders. Each L3 task
 * adds the result of its step; findings go to the run's collector, not here.
 */
export interface IAdoptionRun {
  /**
   * Step 0, the layout; `null` when the repo was refused (`Adoption/ForeignGenerator` or
   * `Adoption/NotStainlessLayout`).
   */
  layout: IAdoptionLayout | null;
  /** Step 1, the preconditions; `null` when the layout step refused the repo and none ran. */
  preconditions: IAdoptionPreconditions | null;
  /**
   * Precondition 3, the input-pinning ladder's trace; `null` when the layout step refused the repo
   * and the ladder did not run.
   */
  inputPinning: IAdoptionInputPinning | null;
}
