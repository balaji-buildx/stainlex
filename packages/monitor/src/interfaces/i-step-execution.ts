import type { IDiagnostic } from '@stainlex/diagnostics';

import type { IMonitorHttpExchange } from './i-monitor-http-exchange.js';
import type { IMonitorHttpRequest } from './i-monitor-http-request.js';
import type { IMonitorStepResult } from './i-monitor-step-result.js';
import type { IOperationReference } from './i-operation-reference.js';

/**
 * What running one step produced.
 */
export interface IStepExecution {
  /** How the step ended, as the report shows it. */
  result: IMonitorStepResult;
  /** The values the step extracted, by variable name; the attempt adds them to its scope. Never reported. */
  extracted: Readonly<Record<string, string>>;
  /** The exchange, for latency and the schema check; `null` for a pause or a step that never sent. */
  exchange: IMonitorHttpExchange | null;
  /**
   * The Warnings the step raised (`Monitor/OperationNotFound`, `Monitor/ResponseSchemaMissing`); empty when none.
   * `CheckRunService` (936) adds them to the run report's diagnostics.
   */
  diagnostics: readonly IDiagnostic[];
  /** Where a `call` step's operation sits in the spec, for the response-schema check; absent for any other step. */
  operation?: IOperationReference;
  /** The request as sent, which the after script sees; absent when nothing was sent. Never reported (task 959). */
  sentRequest?: IMonitorHttpRequest;
}
