import type { IDiagnostic } from '@stainlex/diagnostics';

import type { IMonitorAssertionResult } from './i-monitor-assertion-result.js';

/**
 * How one `matchesSchema` assertion ended (F48, appendix A.6).
 */
export interface ISchemaAssertionOutcome {
  /** The assertion's result. */
  result: IMonitorAssertionResult;
  /** The Warning the outcome raises (`Monitor/OperationNotFound`, `Monitor/ResponseSchemaMissing`); `null` when none. */
  diagnostic: IDiagnostic | null;
}
