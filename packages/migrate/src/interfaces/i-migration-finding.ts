import type { DiagnosticSeverity } from '@stainlex/diagnostics';

/**
 * One diagnostic of the run, as a row of the report's findings.
 */
export interface IMigrationFinding {
  /** The diagnostic code. */
  code: string;
  /** How serious it is. */
  severity: DiagnosticSeverity;
  /** The config or spec file it points at, relative to the workspace root; `null` with no location. */
  file: string | null;
  /** The 1-based line in `file`, or `null` with no location. */
  line: number | null;
  /** The config key it points at, or `null` when it is not about a config key. */
  key: string | null;
  /** The feature that owns `key`, or `null` when there is no key or nothing owns it. */
  owner: string | null;
  /** One sentence, in the user's terms. */
  message: string;
  /** A suggested edit, or `null`. */
  fix: string | null;
}
