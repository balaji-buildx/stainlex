/**
 * How many diagnostics of one code and severity a run printed.
 */
export interface IDiagnosticCount {
  /** The diagnostic code, for example `Unsupported/NotYetWritten`. */
  code: string;
  /** `fatal`, `error`, `warning` or `note`. */
  severity: string;
  /** How many diagnostics had this code and severity. */
  count: number;
}
