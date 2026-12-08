/**
 * What a fixture's conflicts allow the D15 measurement to say (task 643).
 */
export enum ConflictMeasurementVerdict {
  /** The fixture was not adopted and regenerated, so nothing was measured. */
  notMeasured = 'notMeasured',
  /** The fixture was regenerated and nothing conflicted. */
  noConflicts = 'noConflicts',
  /** Too few conflicts to say anything about how they spread over the classes. */
  thin = 'thin',
  /** Enough conflicts to read a spread over the classes. */
  measured = 'measured',
}
