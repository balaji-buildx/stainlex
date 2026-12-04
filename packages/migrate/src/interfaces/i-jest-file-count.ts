/**
 * How many tests one test file holds in a jest run, and how many of them were skipped, so a new SDK
 * that runs fewer of the baseline's tests, or skips more, is never read as passing.
 */
export interface IJestFileCount {
  /** The test file, relative to the tree jest ran in, with forward slashes. */
  readonly file: string;
  /** Every test jest collected in it. */
  readonly tests: number;
  /** The tests in it that were skipped, left to do or disabled. */
  readonly skipped: number;
}
