import type { IBaselineTestFailure } from './i-baseline-test-failure.js';
import type { IScratchCheckRun } from './i-scratch-check-run.js';

/** What a check that failed with no baseline test to blame is described from. */
export interface IUnblamedFailureSource {
  /** The check, whose directories the quoted output no longer names. */
  run: IScratchCheckRun;
  /** The errors the target's reader parsed from the command's output, in any file. */
  parsed: readonly IBaselineTestFailure[];
}
