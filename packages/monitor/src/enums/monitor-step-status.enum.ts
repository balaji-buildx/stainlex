/**
 * How one step, or one assertion of a step, ended (F48, appendix C.2).
 */
export enum MonitorStepStatus {
  /** It ran and held. */
  passed = 'passed',
  /** It ran and did not hold, or failed before a response. */
  failed = 'failed',
  /** It was deliberately not evaluated, such as a `matchesSchema` with no schema for the status (appendix A.6). */
  skipped = 'skipped',
  /** It never ran, because an earlier step of the attempt failed. */
  notRun = 'notRun',
}
