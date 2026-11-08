import type { IValueMatcher } from './i-value-matcher.js';

/**
 * One value matcher in a scenario's expectation, with the node it sits at.
 */
export interface IMatcherSite {
  /** The matcher's node, such as `['expect', 'requests', '0', 'headers', 'idempotency-key']`. */
  segments: readonly string[];
  /** The matcher itself. */
  matcher: IValueMatcher;
}
