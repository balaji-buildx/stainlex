import type { IBenchmarkReport } from './i-benchmark-report.js';
import type { IBenchmarkResult } from './i-benchmark-result.js';

/**
 * What measuring one command produced: the reduced result and the last run's report.
 */
export interface IBenchmarkCommandOutcome {
  /** The median wall time and peak memory, with the method and diagnostic counts. */
  result: IBenchmarkResult;
  /** The last run's JSON report, which the pruning reads. */
  report: IBenchmarkReport;
}
