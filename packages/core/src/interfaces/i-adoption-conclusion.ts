import type { DiagnosticCollector, ISuppressionRule } from '@stainlex/diagnostics';
import type {
  IAdoptionDrift,
  IAdoptionIntegration,
  IAdoptionInvariant,
  IAdoptionLayout,
  IAdoptionRecord,
  IAdoptionRun,
  IAdoptionWorkspace,
} from '@stainlex/migrate';

/**
 * What every `stainlex adopt` run ends with, before its release state is read, `--push` runs and
 * the report is built: a fresh adoption's steps 0 to 6, or what `--resume` found.
 */
export interface IAdoptionConclusion {
  /** The scratch clone. */
  workspace: IAdoptionWorkspace;
  /** The layout; `null` when step 0 refused the repository. */
  layout: IAdoptionLayout | null;
  /** The results of steps 0 to 3. */
  run: IAdoptionRun;
  /** Every finding of the run so far. */
  collector: DiagnosticCollector;
  /** The reasoned suppressions applied before judging the run. */
  suppressionRules: readonly ISuppressionRule[];
  /** Step 4; `null` when it did not run. */
  drift: IAdoptionDrift | null;
  /** Step 5's commits; `null` when it did not run. */
  integration: IAdoptionIntegration | null;
  /** Step 6; `null` when it did not run, or a conflict review holds D. */
  invariant: IAdoptionInvariant | null;
  /** The record step 5 left, which names the forge; `null` when step 5 did not run. */
  record: IAdoptionRecord | null;
  /** Whether `--push` is on. */
  isPushing: boolean;
}
