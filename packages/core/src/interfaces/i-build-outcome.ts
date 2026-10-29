import type { IDiagnostic } from '@stainlex/diagnostics';

import type { ITargetsOutcome } from './i-targets-outcome.js';

/**
 * How a build or a lint ended.
 *
 * @remarks
 * The target fields come from {@link ITargetsOutcome}: empty for `lint`, and for a run that stopped
 * before the write-targets stage.
 */
export interface IBuildOutcome extends ITargetsOutcome {
  /** Every finding of the run, in the collector's deterministic order (F4). */
  diagnostics: readonly IDiagnostic[];
  /**
   * Whether the run failed: a diagnostic at or above `--fail-on`, a Fatal, a failed lint or test
   * step, or a deliberate failure in `error`. The CLI exits `1` when it is `true`, or the error's
   * own exit code when there is one.
   */
  isFailing: boolean;
}
