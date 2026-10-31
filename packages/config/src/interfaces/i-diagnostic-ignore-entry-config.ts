/**
 * One place a diagnostic code is suppressed, written as an object (F4).
 */
export interface IDiagnosticIgnoreEntryConfig {
  /** Suppresses the code only at this spec or config location. */
  readonly location?: string;
  /** Suppresses the code only for this target language. */
  readonly target?: string;
  /** Why the code is suppressed. */
  readonly reason?: string;
}

/**
 * A place a diagnostic code is suppressed: a plain string (the reason), or an object naming the
 * location, the target and the reason.
 */
export type DiagnosticIgnoreEntryConfig = string | IDiagnosticIgnoreEntryConfig;
