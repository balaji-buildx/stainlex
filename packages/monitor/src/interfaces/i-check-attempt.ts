import type { IDiagnostic } from '@stainlex/diagnostics';

import type { IMonitorStepResult } from './i-monitor-step-result.js';

/**
 * What one attempt of a check produced (F48, design §5 step 5).
 */
export interface ICheckAttempt {
  /** One result per step of the check, in order; the steps after the first failure are `notRun`. */
  steps: IMonitorStepResult[];
  /** The Warnings the attempt's steps raised, in step order. */
  diagnostics: IDiagnostic[];
}
