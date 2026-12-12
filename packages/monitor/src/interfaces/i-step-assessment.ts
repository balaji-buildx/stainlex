import type { IDiagnostic } from '@stainlex/diagnostics';

import type { IMonitorAssertionResult } from './i-monitor-assertion-result.js';
import type { IMonitorStepFailure } from './i-monitor-step-failure.js';

/**
 * What a response showed for one step: its extractions and every assertion.
 */
export interface IStepAssessment {
  /** The first extraction that found no value; `null` when every one did. */
  failure: IMonitorStepFailure | null;
  /** One result per assertion, in the order written. */
  assertions: IMonitorAssertionResult[];
  /** The values extracted, by variable name. */
  extracted: Record<string, string>;
  /** The Warnings the assertions raised, such as `Monitor/OperationNotFound`. */
  diagnostics: IDiagnostic[];
}
