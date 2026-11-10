/**
 * One diagnostic in pyright's `--outputjson` report (pyright's command-line documentation lists its
 * fields). Only the fields the baseline check reads are declared; each may be absent.
 */
export interface IPyrightDiagnostic {
  /** The absolute path of the file the diagnostic is about. */
  readonly file?: string;
  /** `error`, `warning` or `information`. */
  readonly severity?: string;
  /** The message, possibly several lines. */
  readonly message?: string;
  /** The rule that raised it, such as `reportAttributeAccessIssue`; absent for a syntax error. */
  readonly rule?: string;
}

/**
 * Pyright's `--outputjson` report, reduced to its diagnostics.
 */
export interface IPyrightReport {
  /** The diagnostics of every checked file. */
  readonly generalDiagnostics?: readonly IPyrightDiagnostic[];
}
