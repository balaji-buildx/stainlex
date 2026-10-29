import type { DiagnosticSeverity } from '../enums/diagnostic-severity.enum.js';

/**
 * Raised when a stage adds a diagnostic whose code is not in the catalogue, or whose severity its
 * catalogue entry does not allow.
 *
 * @remarks
 * **An internal fault, so it is deliberately not a `DomainException`.** Both causes are a defect
 * in the stage that raised the diagnostic, never a problem with the user's input. Conventions §4
 * says an internal fault exits `3` and must not be reported as bad input; `DomainException` can
 * only express `1` and `2`, so this extends `Error` and falls through to the CLI's catch-all, which
 * maps anything that is not a `DomainException` to exit `3`.
 */
export class UnknownDiagnosticCodeException extends Error {
  /**
   * @param diagnosticCode - the code the stage tried to raise.
   * @param severity - the severity the stage tried to raise it at.
   * @param allowedSeverities - the severities the catalogue allows for the code, or `null` when
   *   the code is not in the catalogue at all.
   */
  constructor(
    readonly diagnosticCode: string,
    readonly severity: DiagnosticSeverity,
    allowedSeverities: readonly DiagnosticSeverity[] | null,
  ) {
    super(
      allowedSeverities === null
        ? `The diagnostic code ${diagnosticCode} is not in the diagnostic catalogue.`
        : `The diagnostic code ${diagnosticCode} cannot be raised as ${severity}; the catalogue allows ${allowedSeverities.join(', ')}.`,
    );
    this.name = new.target.name;
  }
}
