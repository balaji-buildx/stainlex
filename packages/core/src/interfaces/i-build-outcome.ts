import type { IDiagnostic } from '@stainlex/diagnostics';

import type { IWrittenTarget } from './i-written-target.js';

/**
 * How a build or a lint ended.
 */
export interface IBuildOutcome {
  /** Every finding of the run, in the collector's deterministic order (F4). */
  diagnostics: readonly IDiagnostic[];
  /** The targets written, in registry order. Empty for `lint` and for a run that stopped. */
  writtenTargets: readonly IWrittenTarget[];
  /**
   * Whether the run failed: a diagnostic at or above `--fail-on`, a failed lint or test step, or a
   * Fatal that stopped the run. The CLI exits `1` when it is `true`.
   */
  isFailing: boolean;
}
