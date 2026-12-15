import { isJsonArray, isJsonObject, type JsonValue } from '@stainlex/config';

import { ComparisonOperator } from '../enums/comparison-operator.enum.js';
import type { IMonitorAssertionConfig } from '../interfaces/i-monitor-assertion-config.js';
import { isJsonValueEqual } from './json-value-equality.function.js';

/** The templated `value` of an assertion; `undefined` for an operator that takes none. */
type ExpectedValue = IMonitorAssertionConfig['value'];

/** What a comparison reads: the actual and the expected value; `undefined` is a missing actual. */
type ComparisonTest = (actual: JsonValue | undefined, expected: ExpectedValue) => boolean;

/**
 * A string that is a finite decimal number, such as `-4`, `1.5`, `.5` or `1e3`. The fraction is one optional
 * `(?:\.\d*)?` group, so a long run of digits in a response that is not a number is rejected in linear time.
 */
const decimalPattern = /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?$/;

/** The operators of appendix A.4, one table so a new one is a row, not a branch. */
const orderedTests: Readonly<Record<string, (actual: number, expected: number) => boolean>> = {
  [ComparisonOperator.lessThan]: (actual, expected) => actual < expected,
  [ComparisonOperator.lessThanOrEqual]: (actual, expected) => actual <= expected,
  [ComparisonOperator.greaterThan]: (actual, expected) => actual > expected,
  [ComparisonOperator.greaterThanOrEqual]: (actual, expected) => actual >= expected,
};

/**
 * Decides whether an actual value meets an operator and an expected value (appendix A.4, stainlex's semantics;
 * Runscope's are UNCONFIRMED beyond their names).
 */
export class ComparisonService {
  private readonly tests: Readonly<Record<ComparisonOperator, ComparisonTest>> = {
    [ComparisonOperator.empty]: (actual) => this.isEmpty(actual),
    [ComparisonOperator.notEmpty]: (actual) => !this.isEmpty(actual),
    [ComparisonOperator.equals]: (actual, expected) => this.isEqual(actual, expected),
    [ComparisonOperator.notEquals]: (actual, expected) => !this.isEqual(actual, expected),
    [ComparisonOperator.contains]: (actual, expected) => this.contains(actual, expected),
    [ComparisonOperator.notContains]: (actual, expected) => !this.contains(actual, expected),
    [ComparisonOperator.hasKey]: (actual, expected) =>
      isJsonObject(actual) && Object.hasOwn(actual, String(expected)),
    [ComparisonOperator.hasValue]: (actual, expected) => this.hasMember(actual, expected),
    [ComparisonOperator.isNull]: (actual) => actual === null,
    [ComparisonOperator.isNumber]: (actual) => this.readNumber(actual) !== undefined,
    [ComparisonOperator.lessThan]: (actual, expected) =>
      this.compareNumbers(ComparisonOperator.lessThan, actual, expected),
    [ComparisonOperator.lessThanOrEqual]: (actual, expected) =>
      this.compareNumbers(ComparisonOperator.lessThanOrEqual, actual, expected),
    [ComparisonOperator.greaterThan]: (actual, expected) =>
      this.compareNumbers(ComparisonOperator.greaterThan, actual, expected),
    [ComparisonOperator.greaterThanOrEqual]: (actual, expected) =>
      this.compareNumbers(ComparisonOperator.greaterThanOrEqual, actual, expected),
  };

  /**
   * Evaluates one operator.
   *
   * @param operator - the comparison.
   * @param actual - the value read from the response; `undefined` when it is missing.
   * @param expected - the templated `value`; `undefined` for an operator that takes none.
   * @returns whether the comparison holds.
   */
  holds(
    operator: ComparisonOperator,
    actual: JsonValue | undefined,
    expected: ExpectedValue,
  ): boolean {
    return this.tests[operator](actual, expected);
  }

  /**
   * Whether an operator orders two numbers, so a non-number on either side is "not a number" rather than a plain
   * mismatch.
   *
   * @param operator - the comparison.
   * @returns true for `lessThan`, `lessThanOrEqual`, `greaterThan` and `greaterThanOrEqual`.
   */
  isOrdering(operator: ComparisonOperator): boolean {
    return Object.hasOwn(orderedTests, operator);
  }

  /**
   * Reads a value as a finite number.
   *
   * @param value - a JSON value.
   * @returns the number for a finite JSON number or a string that is a finite decimal; otherwise `undefined`.
   */
  readNumber(value: JsonValue | undefined): number | undefined {
    if (typeof value === 'number') {
      return Number.isFinite(value) ? value : undefined;
    }
    if (typeof value === 'string' && decimalPattern.test(value.trim())) {
      return Number(value.trim());
    }
    return undefined;
  }

  /** `""`, `[]`, `{}`, `null` or missing. */
  private isEmpty(actual: JsonValue | undefined): boolean {
    if (actual === undefined || actual === null || actual === '') {
      return true;
    }
    if (isJsonArray(actual)) {
      return actual.length === 0;
    }
    return isJsonObject(actual) && Object.keys(actual).length === 0;
  }

  /**
   * A number `expected` compares numerically; a number actual against a string `expected` compares to the number
   * the string reads as (2026-12-12, so `{{count}}` holding `5` equals a JSON `5`); a string actual compares to the
   * string form; else strict equality.
   */
  private isEqual(actual: JsonValue | undefined, expected: ExpectedValue): boolean {
    if (actual === undefined || expected === undefined) {
      return false;
    }
    if (typeof expected === 'number') {
      return this.readNumber(actual) === expected;
    }
    if (typeof actual === 'number' && typeof expected === 'string') {
      return this.readNumber(expected) === actual;
    }
    if (typeof actual === 'string') {
      return actual === String(expected);
    }
    return isJsonValueEqual(actual, expected);
  }

  /** A string actual holds the substring; an array actual has an element equal by `equals`; anything else fails. */
  private contains(actual: JsonValue | undefined, expected: ExpectedValue): boolean {
    if (typeof actual === 'string') {
      return expected !== undefined && actual.includes(String(expected));
    }
    return isJsonArray(actual) && actual.some((element) => this.isEqual(element, expected));
  }

  /** An object or array actual has a member equal by `equals`. */
  private hasMember(actual: JsonValue | undefined, expected: ExpectedValue): boolean {
    if (isJsonArray(actual)) {
      return actual.some((member) => this.isEqual(member, expected));
    }
    return (
      isJsonObject(actual) && Object.values(actual).some((member) => this.isEqual(member, expected))
    );
  }

  /** Both sides read as finite numbers, then ordered; otherwise the comparison fails. */
  private compareNumbers(
    operator: ComparisonOperator,
    actual: JsonValue | undefined,
    expected: ExpectedValue,
  ): boolean {
    const left = this.readNumber(actual);
    const right = this.readNumber(expected);
    return (
      left !== undefined && right !== undefined && orderedTests[operator]?.(left, right) === true
    );
  }
}
