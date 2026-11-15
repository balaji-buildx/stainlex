import type { IDiagnostic } from '@stainlex/diagnostics';
import type { ISdkModelDiff } from '@stainlex/sdk-model';

import type { IAcknowledgedBreak } from './i-acknowledged-break.js';
import type { IDiffBaseline } from './i-diff-baseline.js';
import type { IDiffTargetChanges } from './i-diff-target-changes.js';

/**
 * What `stainlex diff --format json` prints (F41, F42).
 *
 * @remarks
 * A document of its own, not the build and lint result. Keys are written in this order, and every
 * path is relative to the head's workspace root, so the same two revisions print the same bytes
 * offline and in CI (F41 acceptance 4). Its schema is `diffResultSchema`, one of the documents
 * `stainlex schema --result` accepts.
 */
export interface IDiffJsonReport {
  /** The result schema's version, `cliResultSchemaVersion`. */
  schemaVersion: number;
  /** Whether the run exits `1`: a kept diagnostic at or above `--fail-on`. */
  isFailing: boolean;
  /** The base revision, as given. */
  base: string;
  /** The head revision as given, or `null` for the working tree. */
  head: string | null;
  /** The surface changes of every target both builds wrote. */
  targets: readonly IDiffTargetChanges[];
  /** What the SDK model says changed, with the config key responsible for each change. */
  modelDiff: ISdkModelDiff;
  /** The baseline compile checks run (`--breaking`). */
  baselines: readonly IDiffBaseline[];
  /** The findings that were not acknowledged, in F4's shape. */
  diagnostics: readonly IDiagnostic[];
  /** The breaks the head config acknowledged, each with its reason. */
  acknowledged: readonly IAcknowledgedBreak[];
}
