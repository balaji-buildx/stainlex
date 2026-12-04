import type { IParityResult } from '@stainlex/migrate';

import type { IBuildRefusal } from './i-build-refusal.js';

/**
 * How one fixture's M7 parity run ended (tasks 633 and 634): refused at the build, or compared by
 * the parity runner.
 */
export interface IParityRunOutcome {
  /** Why no new SDK was written; `null` when the build wrote one. */
  refusal: IBuildRefusal | null;
  /** The parity runner's result; `null` when the build refused. */
  result: IParityResult | null;
  /** The codes the parity runner raised, in order; empty when it did not run. */
  parityCodes: string[];
}
