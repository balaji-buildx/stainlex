import type { IDiagnostic } from '@stainlex/diagnostics';
import type { ISdkModelDiff } from '@stainlex/sdk-model';

import type { IAcknowledgedBreak } from './i-acknowledged-break.js';
import type { IDiffBaseline } from './i-diff-baseline.js';
import type { IDiffTargetChanges } from './i-diff-target-changes.js';

/**
 * What `stainlex diff` found between two builds (F41).
 *
 * @remarks
 * It is built from nothing but the two builds' output and the head's config, with no clock and no
 * randomness, so the same two revisions give the same outcome offline and in CI (F41 acceptance 4).
 */
export interface IDiffOutcome {
  /** The base revision, as given. */
  base: string;
  /** The head revision as given, or `null` for the working tree. */
  head: string | null;
  /** The surface changes of every target both builds wrote, in target order. */
  targets: readonly IDiffTargetChanges[];
  /** What the SDK model says changed, with the config key responsible for each change. */
  modelDiff: ISdkModelDiff;
  /** The baseline compile checks run (`--breaking`), in target order. */
  baselines: readonly IDiffBaseline[];
  /** The findings that were not acknowledged, in the collector's deterministic order. */
  diagnostics: readonly IDiagnostic[];
  /** The breaks the head config acknowledged, each with its reason, in the order they were found. */
  acknowledged: readonly IAcknowledgedBreak[];
  /** Whether the run failed: a kept diagnostic at or above `--fail-on`. */
  isFailing: boolean;
  /**
   * The base build's own findings, in the collector's order, their paths relative to the base's
   * workspace root. Not the diff's findings: `stainlex diff` does not print them; the action's
   * `preview` mode compares them with the head's to report what the change introduced and fixed.
   */
  baseBuildDiagnostics: readonly IDiagnostic[];
  /** The head build's own findings, likewise, relative to the head's workspace root. */
  headBuildDiagnostics: readonly IDiagnostic[];
}
