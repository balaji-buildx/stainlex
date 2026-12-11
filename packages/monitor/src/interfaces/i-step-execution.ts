import type { IMonitorHttpExchange } from './i-monitor-http-exchange.js';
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
  /** Where a `call` step's operation sits in the spec, for the response-schema check; absent for any other step. */
  operation?: IOperationReference;
}
