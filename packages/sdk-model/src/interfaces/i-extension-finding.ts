import type { DiagnosticSeverity } from '@stainlex/diagnostics';

/**
 * What the extension scan decided about one extension, before it is given a location.
 */
export interface IExtensionFinding {
  /** The diagnostic code. */
  code: string;
  /** The severity. */
  severity: DiagnosticSeverity;
  /** The message. */
  message: string;
  /** The suggested fix, or `null`. */
  fix: string | null;
}
