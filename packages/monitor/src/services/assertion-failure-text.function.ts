import { matchesSchemaDescription } from '../constants/monitor-defaults.constant.js';
import type { IMonitorAssertionResult } from '../interfaces/i-monitor-assertion-result.js';

/**
 * The one line that says why an assertion failed, shared by every plain-text surface that prints it: `monitor run`'s
 * `pretty` lines, `monitor explain` and the JUnit report (D-12).
 *
 * @remarks
 * A failed `matchesSchema` records its own name as `expected` and the first schema error as `actual`, so
 * `expected matchesSchema, got at /total: ...` would read as a stutter; it prints the schema error alone. Every other
 * assertion prints what it expected and what it got. The HTML report escapes each part and so builds the same two shapes
 * itself, from the same {@link matchesSchemaDescription} branch.
 *
 * @param assertion - a failed assertion result.
 * @returns `<description>: <actual>` for `matchesSchema`, else `<description>: expected <expected>, got <actual>`.
 */
export function describeAssertionFailure(assertion: IMonitorAssertionResult): string {
  return assertion.description === matchesSchemaDescription
    ? `${assertion.description}: ${assertion.actual}`
    : `${assertion.description}: expected ${assertion.expected}, got ${assertion.actual}`;
}
