import type { IParityResult } from '@stainlex/migrate';

import type { IPythonBuildRefusal } from './i-python-build-refusal.js';

/**
 * How one Python fixture's parity run ended: refused at the build, or compared by the parity runner.
 */
export interface IPythonParityOutcome {
  /** Why no new SDK was written; `null` when the build wrote one. */
  refusal: IPythonBuildRefusal | null;
  /** The parity runner's result; `null` when the build refused. */
  result: IParityResult | null;
  /** The codes the parity runner raised, in order; empty when it did not run. */
  parityCodes: string[];
}
