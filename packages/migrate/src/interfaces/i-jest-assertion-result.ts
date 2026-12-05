/**
 * One test's result in jest's JSON report (`--json`): the fields stainlex reads of jest 29.7.0's
 * `FormattedAssertionResult` (`@jest/test-result` 29.7.0 `build/index.d.ts`).
 */
export interface IJestAssertionResult {
  /** The titles of the `describe` blocks the test sits in, outermost first. */
  readonly ancestorTitles: readonly string[];
  /** The test's own title. */
  readonly title: string;
  /** How it ended: `passed`, `failed`, `pending` (skipped), `todo`, and the rest of jest's statuses. */
  readonly status: string;
}
