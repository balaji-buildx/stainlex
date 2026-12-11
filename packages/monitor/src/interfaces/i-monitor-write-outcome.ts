import type { IDiagnostic } from '@stainlex/diagnostics';

/**
 * What a monitor command that writes files did (F48, appendix D.2): `init`, `import runscope` and `generate`, all
 * through `CheckFileWriterService.writeAll` (task 954).
 *
 * @remarks
 * Either the whole batch is planned, and written unless this was a dry run, or it is refused and nothing is planned
 * or written, with the reasons in `diagnostics`. A file created by another process mid-batch is the one exception:
 * the files already written stay listed in `writtenPaths`.
 */
export interface IMonitorWriteOutcome {
  /** The paths the batch would create, in the order given; empty when the batch was refused. */
  plannedPaths: readonly string[];
  /** The paths actually created; empty under dry run and when the batch was refused. */
  writtenPaths: readonly string[];
  /** Every `Monitor/*` diagnostic raised, e.g. `Monitor/ImportTargetExists` or `Monitor/ImportFileInvalid`. */
  diagnostics: readonly IDiagnostic[];
  /** Whether the command fails: a `Monitor/*` Error was raised. */
  isFailing: boolean;
}
