import type { ISdkModel } from '@stainlex/sdk-model';

import type { IBuildOutcome } from './i-build-outcome.js';

/**
 * A build's outcome, and the SDK model its write stage wrote from.
 */
export interface IBuildWithModel {
  /** How the build ended. */
  outcome: IBuildOutcome;
  /** The SDK model the write stage was given, or `null` when the run stopped before that stage. */
  model: ISdkModel | null;
}
