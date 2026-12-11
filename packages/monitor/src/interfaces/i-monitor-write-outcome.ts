import type { IDiagnostic } from '@stainlex/diagnostics';

/**
 * What a monitor command that writes files did (F48, appendix D.2): `init`, `import runscope` and `generate`.
 */
export interface IMonitorWriteOutcome {
  /** The files written; empty under `--dry-run`. */
  writtenPaths: string[];
  /** The files the command would write, whether or not it did. */
  plannedPaths: string[];
  /** Every `Monitor/*` diagnostic it raised. */
  diagnostics: IDiagnostic[];
  /** Whether the command fails: a `Monitor/*` Error was raised. */
  isFailing: boolean;
}
