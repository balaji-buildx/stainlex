import { AssertionSource } from '../enums/assertion-source.enum.js';
import { ComparisonOperator } from '../enums/comparison-operator.enum.js';
import { ExtractionSource } from '../enums/extraction-source.enum.js';
import type { IRunscopeNameMapping } from '../interfaces/i-runscope-name-mapping.js';

/**
 * Assertion source names (mapping page section 2). `response_status`, `response_json` and `response_time` are
 * confirmed; the rest are UNCONFIRMED (`assertion.source:*` in `fixture-assumptions.json`).
 */
export const runscopeAssertionSources: ReadonlyMap<
  string,
  IRunscopeNameMapping<AssertionSource>
> = new Map([
  ['response_status', { target: AssertionSource.status, confirmed: true }],
  ['response_json', { target: AssertionSource.json, confirmed: true }],
  ['response_time', { target: AssertionSource.responseTime, confirmed: true }],
  ['response_headers', { target: AssertionSource.header, confirmed: false }],
  ['response_text', { target: AssertionSource.text, confirmed: false }],
  ['response_size', { target: AssertionSource.responseSize, confirmed: false }],
]);

/** The XML body source: reported unless a later task adds an XML source (mapping page section 2). */
export const runscopeXmlSource = 'response_xml';

/**
 * Comparison names (mapping page section 3). `equal`, `equal_number` and `is_less_than_or_equal` are confirmed;
 * the rest are UNCONFIRMED (`assertion.comparison:*`), matched by the documented operator.
 */
export const runscopeComparisons: ReadonlyMap<
  string,
  IRunscopeNameMapping<ComparisonOperator>
> = new Map([
  ['equal', { target: ComparisonOperator.equals, confirmed: true }],
  ['equal_number', { target: ComparisonOperator.equals, confirmed: true }],
  ['is_less_than_or_equal', { target: ComparisonOperator.lessThanOrEqual, confirmed: true }],
  ['not_equal', { target: ComparisonOperator.notEquals, confirmed: false }],
  ['is_empty', { target: ComparisonOperator.empty, confirmed: false }],
  ['is_not_empty', { target: ComparisonOperator.notEmpty, confirmed: false }],
  ['contains', { target: ComparisonOperator.contains, confirmed: false }],
  ['does_not_contain', { target: ComparisonOperator.notContains, confirmed: false }],
  ['has_key', { target: ComparisonOperator.hasKey, confirmed: false }],
  ['has_value', { target: ComparisonOperator.hasValue, confirmed: false }],
  ['is_null', { target: ComparisonOperator.isNull, confirmed: false }],
  ['is_a_number', { target: ComparisonOperator.isNumber, confirmed: false }],
  ['is_less_than', { target: ComparisonOperator.lessThan, confirmed: false }],
  ['is_greater_than', { target: ComparisonOperator.greaterThan, confirmed: false }],
  ['is_greater_than_or_equal', { target: ComparisonOperator.greaterThanOrEqual, confirmed: false }],
]);

/** Runscope's numeric equality: it becomes `equals` with a number `value` (mapping page section 3). */
export const runscopeNumberEqualName = 'equal_number';

/** The operators that take no `value` (appendix A.3). */
export const valuelessOperators: ReadonlySet<ComparisonOperator> = new Set([
  ComparisonOperator.empty,
  ComparisonOperator.notEmpty,
  ComparisonOperator.isNull,
  ComparisonOperator.isNumber,
]);

/** The sources whose actual is a number, so an `equals` value is written as a number (appendix A.4). */
export const numericAssertionSources: ReadonlySet<AssertionSource> = new Set([
  AssertionSource.status,
  AssertionSource.responseTime,
  AssertionSource.responseSize,
]);

/**
 * Extraction source names (mapping page section 4). `response_json` is confirmed; the others are UNCONFIRMED
 * (`extraction.source:*`).
 */
export const runscopeExtractionSources: ReadonlyMap<
  string,
  IRunscopeNameMapping<ExtractionSource>
> = new Map([
  ['response_json', { target: ExtractionSource.json, confirmed: true }],
  ['response_headers', { target: ExtractionSource.header, confirmed: false }],
  ['response_status', { target: ExtractionSource.status, confirmed: false }],
]);

/** The newer step types, UNCONFIRMED (`step_type:*`): reported, not converted (mapping page section 1). */
export const runscopeNewerStepTypes: ReadonlySet<string> = new Set([
  'mcp',
  'websocket',
  'curl',
  'incoming',
]);
