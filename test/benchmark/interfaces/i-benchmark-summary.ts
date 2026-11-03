import type { IBenchmarkMachine } from './i-benchmark-machine.js';
import type { IBenchmarkResult } from './i-benchmark-result.js';

/**
 * Everything one benchmark run prints: when, on what machine, and each command's result.
 */
export interface IBenchmarkSummary {
  /** The run's date, `YYYY-MM-DD`. */
  date: string;
  /** The machine it ran on. */
  machine: IBenchmarkMachine;
  /** How many times each command ran; each result is the median of them. */
  runsPerCommand: number;
  /** The `lint` result, then the `build` result. */
  results: IBenchmarkResult[];
  /**
   * The targets the pruned build did not write because a step failed. The benchmark records the
   * failure instead of gating on it: the build's time and memory are measured up to where it stopped.
   */
  buildFailedTargets: readonly string[];
}
