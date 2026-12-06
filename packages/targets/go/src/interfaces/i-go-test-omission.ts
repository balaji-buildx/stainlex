/**
 * A value a generated Go test does not write (M5b task 466): an optional field left out of the test
 * with optional params, or a required one whose test is generated as skipped. Either is the Warning
 * `Test/ValueOmitted` (F35).
 */
export interface IGoTestOmission {
  /** The wire name of the parameter whose value is not written. */
  wireName: string;
  /** Why not, as a noun phrase that follows `is`, for example `an enum, which …`. */
  reason: string;
}
