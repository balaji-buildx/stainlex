/**
 * Why a step failed (F48, appendix C.2): the `<failure kind>` of a Slack line (appendix B.2) and the JUnit
 * failure `type` (appendix C.3).
 */
export enum MonitorFailureKind {
  /** An assertion did not hold. */
  assertion = 'assertion',
  /** No response arrived within the step's timeout. */
  timeout = 'timeout',
  /** The connection failed: refused, reset or not resolved. */
  network = 'network',
  /** A `{{name}}` the step uses has no value. */
  unresolvedVariable = 'unresolvedVariable',
  /** A before or after script failed. */
  script = 'script',
  /** The whole check ran past its time limit. */
  checkTimeout = 'checkTimeout',
  /** The step cannot run as written, such as a `call` with no loadable SDK model. */
  configuration = 'configuration',
}
