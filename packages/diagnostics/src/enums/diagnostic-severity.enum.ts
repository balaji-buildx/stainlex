/**
 * How serious a diagnostic is. The four levels are Stainless's own, and a `diagnostics.ignored`
 * entry written for Stainless relies on their meaning.
 *
 * @remarks
 * The enum does not carry the order. Severity order is `severityRank`, declared once in
 * `diagnostic-catalogue.constant.ts`, so there is a single place that says which is worse.
 */
export enum DiagnosticSeverity {
  /** Investigate before 1.0.0. */
  note = 'note',
  /** Resolve before 1.0.0. */
  warning = 'warning',
  /** Resolve before a 0.0.1 release. */
  error = 'error',
  /** Stops the run, and nothing is written. Cannot be suppressed. */
  fatal = 'fatal',
}
