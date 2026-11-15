/** What a pytest run's `-rs` report and final summary line say (task 431). */
export interface IPytestSummary {
  /** How many tests passed. */
  passed: number;
  /** How many failed. */
  failed: number;
  /** How many errored. */
  errors: number;
  /** How many were skipped. */
  skipped: number;
  /** Each skip's reason, as `-rs` prints it, once per `SKIPPED [n]` line. */
  skipReasons: readonly string[];
}
