import type { IBenchmarkSpecNodeLocation } from './i-benchmark-spec-node-location.js';

/**
 * Where a diagnostic points, as far as the benchmark reads it.
 */
export interface IBenchmarkDiagnosticLocation {
  /** The spec node, or `null` when the diagnostic is not about the spec. */
  spec: IBenchmarkSpecNodeLocation | null;
}
