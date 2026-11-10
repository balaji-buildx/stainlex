import type { IBaselineTestFailure } from './i-baseline-test-failure.js';

/**
 * What a baseline compile check found.
 */
export interface IBaselineCompileOutcome {
  /** The commit whose tests were checked, or `null` when the repository has no baseline. */
  readonly baselineRevision: string | null;
  /** The baseline's test files, sorted, that were laid over the new output. */
  readonly checkedFiles: readonly string[];
  /** The baseline tests that fail the check, sorted by file, each once. */
  readonly failures: readonly IBaselineTestFailure[];
}
