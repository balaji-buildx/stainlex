/**
 * The likely cause `monitor explain` gives a failed check, by fixed rules (F48, design §12).
 */
export enum FailureClass {
  /** The host could not be reached. */
  network = 'network',
  /** No response arrived in time. */
  timeout = 'timeout',
  /** The response arrived with an unexpected status. */
  status = 'status',
  /** The response no longer matches the operation's schema in the spec. */
  schemaDrift = 'schemaDrift',
  /** Another assertion did not hold. */
  assertion = 'assertion',
  /** A variable the check uses had no value. */
  unresolvedVariable = 'unresolvedVariable',
  /** A before or after script failed. */
  script = 'script',
  /** The check file or its environment cannot run as written. */
  configuration = 'configuration',
}
