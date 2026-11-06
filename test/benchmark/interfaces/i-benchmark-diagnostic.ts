import type { IBenchmarkDiagnosticLocation } from './i-benchmark-diagnostic-location.js';

/**
 * One diagnostic in the CLI's JSON output, as far as the benchmark reads it.
 */
export interface IBenchmarkDiagnostic {
  /** The diagnostic code, for example `Unsupported/NotYetWritten`. */
  code: string;
  /** `fatal`, `error`, `warning` or `note`. */
  severity: string;
  /** Where the diagnostic points. */
  location: IBenchmarkDiagnosticLocation;
}
