/** A test file that calls a README example (M5b task 466): the slot it reads, and how it is named. */
export interface IGoExampleTestSlot {
  /** The `readme.example_requests` slot, `default` or `headline`. */
  slot: string;
  /** The file's path, `client_test.go` or `usage_test.go`. */
  path: string;
  /** What its tests do with the example, as a Note words it: `its tests call`. */
  subject: string;
}
