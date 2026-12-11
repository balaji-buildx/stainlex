/**
 * How an assertion compares the actual value with `value` (F48, appendix A.3; semantics in A.4).
 */
export enum ComparisonOperator {
  /** The actual is `""`, `[]`, `{}`, `null` or missing. Takes no `value`. */
  empty = 'empty',
  /** The actual is none of those. Takes no `value`. */
  notEmpty = 'notEmpty',
  /** The actual equals `value`. */
  equals = 'equals',
  /** The actual does not equal `value`. */
  notEquals = 'notEquals',
  /** A string actual contains `value`, or an array actual has an element equal to it. */
  contains = 'contains',
  /** The negation of `contains`. */
  notContains = 'notContains',
  /** An object actual has an own key `value`. */
  hasKey = 'hasKey',
  /** An object or array actual has a member equal to `value`. */
  hasValue = 'hasValue',
  /** The actual is JSON `null`. Takes no `value`. */
  isNull = 'isNull',
  /** The actual is a JSON number or a string that is a finite decimal. Takes no `value`. */
  isNumber = 'isNumber',
  /** The actual is less than `value`. */
  lessThan = 'lessThan',
  /** The actual is less than or equal to `value`. */
  lessThanOrEqual = 'lessThanOrEqual',
  /** The actual is greater than `value`. */
  greaterThan = 'greaterThan',
  /** The actual is greater than or equal to `value`. */
  greaterThanOrEqual = 'greaterThanOrEqual',
}
