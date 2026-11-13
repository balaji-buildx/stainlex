import type { IAdoptionLayout } from './i-adoption-layout.js';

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
}
