import type { DiagnosticSeverity } from '../enums/diagnostic-severity.enum.js';

/**
 * One entry of the diagnostic catalogue: a code, and the severities it may be raised at.
 */
export interface IDiagnosticDefinition {
  /** The code this entry describes. Unique within the catalogue. */
  code: string;
  /** The severities a stage may raise this code at. */
  allowedSeverities: readonly DiagnosticSeverity[];
  /** The id of the feature that raises the code, for example `F2`. */
  owner: string;
}
