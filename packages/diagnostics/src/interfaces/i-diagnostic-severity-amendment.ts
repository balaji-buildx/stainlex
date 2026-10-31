import type { DiagnosticSeverity } from '../enums/diagnostic-severity.enum.js';

/**
 * A decided deviation from the Stainless catalogue: one extra severity a code may be raised at.
 */
export interface IDiagnosticSeverityAmendment {
  /** The code the amendment applies to. Must be a code of the Stainless catalogue. */
  code: string;
  /** The severity added to the severities the Stainless catalogue allows for the code. */
  addedSeverity: DiagnosticSeverity;
  /** The decision that made the deviation, for example `D28`. */
  source: string;
}
