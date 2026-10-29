import type { DiagnosticSeverity } from '@stainlex/diagnostics';

/**
 * A key already reported as `Config/NotYetHonoured`, so that its descendants can tell whether that
 * finding already covers them.
 */
export interface IReportedBlock {
  /** The reported key's key-path tokens. */
  tokens: readonly string[];
  /** The feature that owns the reported key. */
  feature: string;
  /** The severity it was reported at. */
  severity: DiagnosticSeverity;
}
