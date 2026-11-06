import type { IValueMatcher } from './i-value-matcher.js';

/**
 * The raw response a `withResponse` call must report.
 */
export interface IExpectedResponse {
  /** The status code. */
  status: number;
  /** Matchers by lower-case header name. */
  headers?: Record<string, IValueMatcher>;
}
