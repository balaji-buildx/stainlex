import type { IBenchmarkDiagnostic } from './i-benchmark-diagnostic.js';

/**
 * The document `stainlex lint|build --format json` prints, as far as the benchmark reads it.
 */
export interface IBenchmarkReport {
  /** Every diagnostic, in output order. */
  diagnostics: readonly IBenchmarkDiagnostic[];
  /** The targets that were not written because a step failed. */
  failedTargets: readonly string[];
}
