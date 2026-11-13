import type { IDiagnostic } from '@stainlex/diagnostics';
import type { IAdoptionRun } from '@stainlex/migrate';

/**
 * What `stainlex adopt` found so far (F46).
 */
export interface IAdoptOutcome {
  /** The step results the adoption report renders. */
  run: IAdoptionRun;
  /** The findings, in the order raised. */
  diagnostics: readonly IDiagnostic[];
  /** Whether the run failed: an unsuppressed Error or Fatal. */
  isFailing: boolean;
}
