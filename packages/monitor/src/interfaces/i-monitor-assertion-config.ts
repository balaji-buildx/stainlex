import type { AssertionSource } from '../enums/assertion-source.enum.js';
import type { ComparisonOperator } from '../enums/comparison-operator.enum.js';

/**
 * One assertion of a step (F48, appendix A.3): either `matchesSchema`, or `source` with `is`.
 */
export interface IMonitorAssertionConfig {
  /** Checks the response against the spec's response schema (A.6). Stands alone. */
  matchesSchema?: true;
  /** The part of the response to read. */
  source?: AssertionSource;
  /** A JSONPath subset; for source `json` only. */
  path?: string;
  /** A header name; for source `header` only. */
  name?: string;
  /** The comparison. */
  is?: ComparisonOperator;
  /** The expected value, templated first; absent for `empty`, `notEmpty`, `isNull` and `isNumber`. */
  value?: string | number | boolean | null;
}
