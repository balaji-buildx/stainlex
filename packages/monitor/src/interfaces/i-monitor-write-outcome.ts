import type { IDiagnostic } from '@stainlex/diagnostics';

/**
 * What `CheckFileWriterService.writeAll` did (F48 task 954).
 *
 * @remarks
 * Either the whole batch is planned, and written unless this was a dry run, or it is refused and nothing is
 * planned or written, with the reasons in `diagnostics`.
 */
export interface IMonitorWriteOutcome {
  /** The paths the batch would create, in the order given; empty when the batch was refused. */
  plannedPaths: readonly string[];
  /** The paths actually created; empty under dry run and when the batch was refused. */
  writtenPaths: readonly string[];
  /** Why the batch was refused: `Monitor/ImportTargetExists` or `Monitor/ImportFileInvalid` errors. */
  diagnostics: readonly IDiagnostic[];
}
