import type { IDiagnostic } from '@stainlex/diagnostics';

import type { IMonitorCheckResult } from './i-monitor-check-result.js';

/**
 * What running one check produced (F48, design §5 step 5): its result and the diagnostics the run report collects.
 */
export interface ICheckExecution {
  /** How the check ended, as the report shows it. */
  result: IMonitorCheckResult;
  /** The pre-flight's diagnostics, then the Warnings of the last attempt's steps, in step order. */
  diagnostics: readonly IDiagnostic[];
}
