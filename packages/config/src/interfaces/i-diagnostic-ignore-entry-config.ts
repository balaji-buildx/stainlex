/**
 * One place a diagnostic code is suppressed, written as an object (F4).
 *
 * @remarks
 * Every key is optional in the type. The config reference calls `reason` required, which the
 * schema does not enforce yet.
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
 *
 * @remarks
 * A union rather than an interface, because the plain-string form has no keys. The schema accepts
 * both forms with one union `type`.
 */
export type DiagnosticIgnoreEntryConfig = string | IDiagnosticIgnoreEntryConfig;
