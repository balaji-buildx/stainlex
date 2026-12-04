import type { DomainException, IDiagnostic } from '@stainlex/diagnostics';
import type {
  IAdoptionIntegration,
  IAdoptionPush,
  IAdoptionReport,
  IAdoptionRollback,
  IAdoptionRun,
} from '@stainlex/migrate';

/**
 * What `stainlex adopt` did (F46): its steps' results, its adoption report, and what `--push`,
 * `--resume` or `--rollback` changed on the remote.
 */
export interface IAdoptOutcome {
  /** The results of steps 0 to 3; on `--resume` and `--rollback`, the layout alone. */
  run: IAdoptionRun;
  /** The findings after reasoned suppressions, in the order raised. */
  diagnostics: readonly IDiagnostic[];
  /** Whether the run failed: an unsuppressed Error or Fatal. */
  isFailing: boolean;
  /** The adoption report (M7 appendix §C), which `--format json` prints. */
  report: IAdoptionReport;
  /** The report as Markdown, which `--format pretty` prints. */
  markdown: string;
  /** Step 5's commits, G0, G1, N0 and N1 or the conflict; `null` when step 5 did not run. */
  integration: IAdoptionIntegration | null;
  /** What `--push` pushed and the PR it found or opened; `null` without `--push` or when it failed. */
  push: IAdoptionPush | null;
  /** What `--rollback` reverted after a push; `null` otherwise, and when it only deleted the clone. */
  rollback: IAdoptionRollback | null;
  /**
   * The deliberate failure of `--push` or the conflict review it opens (a refusal, a moved branch,
   * a forge that refused), reported after the report is printed so the report is never lost; the
   * scratch clone and its record are kept, so `--resume --push` finishes the push. `null` when none.
   */
  pushFailure: DomainException | null;
}
