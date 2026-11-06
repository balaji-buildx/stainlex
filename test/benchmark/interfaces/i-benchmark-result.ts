import type { IDiagnosticCount } from './i-diagnostic-count.js';

/**
 * One command's benchmark result: the median of its measured runs.
 */
export interface IBenchmarkResult {
  /** The CLI command that was measured. */
  command: 'lint' | 'build';
  /** The median wall-clock time of the runs, in milliseconds. */
  wallMs: number;
  /** The median peak resident set size of the CLI process, in kilobytes. */
  maxRssKb: number;
  /** How many methods the measured config declares. */
  methodCount: number;
  /** The diagnostics the last run printed, counted by code and severity, in code order. */
  diagnosticCounts: readonly IDiagnosticCount[];
}
