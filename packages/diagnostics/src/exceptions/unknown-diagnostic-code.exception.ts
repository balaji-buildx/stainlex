import type { DiagnosticSeverity } from '../enums/diagnostic-severity.enum';
import { DomainException } from './domain.exception';

/**
 * Raised when a stage adds a diagnostic whose code is not in the catalogue, or whose severity its
 * catalogue entry does not allow.
 *
 * @remarks
 * Both causes are a defect in the stage, not in the user's input, so the message names the code
 * and what the catalogue permits. That is an internal fault, which the conventions say exits `3`,
 * but `DomainException` only expresses `1` and `2`, so this exits `1` until the CLI decides how an
 * internal fault is represented (widen `DomainException`, or stop extending it).
 */
export class UnknownDiagnosticCodeException extends DomainException {
  readonly code = 'unknownDiagnosticCode';

  readonly exitCode = 1;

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
  }
}
