/**
 * What a check's steps add up to, for the fields of its Slack card (F48, derived from `IMonitorStepResult`).
 */
export interface ICardCounts {
  /** Steps that sent a request. */
  requestsExecuted: number;
  /** Assertions that held. */
  assertionsPassed: number;
  /** Assertions that were evaluated: held or failed, never skipped. */
  assertionsEvaluated: number;
  /** `matchesSchema` assertions that held. */
  schemaChecksPassed: number;
  /** `matchesSchema` assertions that were evaluated. */
  schemaChecksEvaluated: number;
  /** Scripts that ran, over every step. */
  scriptsRun: number;
  /** Scripts that finished without failing. */
  scriptsPassed: number;
  /** The summed response time of the steps that received a response, in milliseconds. */
  totalResponseMs: number;
}
