import { ValueMatcherService } from '@stainlex/conformance';
import type { JsonValue } from '@stainlex/config';

import { maxTextLength } from '../constants/monitor-defaults.constant.js';
import { wholeTemplatePattern } from '../constants/monitor-literal.constant.js';
import { AssertionSource } from '../enums/assertion-source.enum.js';
import { ComparisonOperator } from '../enums/comparison-operator.enum.js';
import { MonitorStepStatus } from '../enums/monitor-step-status.enum.js';
import type { IMonitorAssertionConfig } from '../interfaces/i-monitor-assertion-config.js';
import type { IMonitorAssertionResult } from '../interfaces/i-monitor-assertion-result.js';
import type { IMonitorHttpExchange } from '../interfaces/i-monitor-http-exchange.js';
import type { IRedactionSet } from '../interfaces/i-redaction-set.js';
import type { IVariableScope } from '../interfaces/i-variable-scope.js';
import { ComparisonService } from './comparison.service.js';
import { ResponseValueService } from './response-value.service.js';
import { SecretRedactionService } from './secret-redaction.service.js';
import { TemplateResolverService } from './template-resolver.service.js';

/** The templated `value` of an assertion. */
type ExpectedValue = IMonitorAssertionConfig['value'];

/**
 * Evaluates one `source` and `is` assertion against a recorded exchange (appendix A.4). `matchesSchema` is the
 * schema validator's, not this service's.
 */
export class AssertionEvaluatorService {
  private readonly valueMatcher = new ValueMatcherService();

  constructor(
    private readonly responseValue: ResponseValueService = new ResponseValueService(),
    private readonly comparison: ComparisonService = new ComparisonService(),
    private readonly templates: TemplateResolverService = new TemplateResolverService(),
    private readonly redactor: SecretRedactionService = new SecretRedactionService(),
  ) {}

  /**
   * Evaluates one assertion.
   *
   * @remarks
   * The `value` is templated first. `header` with `equals` is `ValueMatcherService`'s rule (design §5); every
   * other case is decided here. `expected`, `actual` and `description` are redacted first and `expected` and `actual` capped after, so a secret
   * straddling the cut never leaves a prefix.
   *
   * @param assertion - an assertion with `source` and `is`.
   * @param exchange - the recorded exchange.
   * @param scope - the variables the `value` template reads.
   * @param redaction - the secrets to remove from every text of the result.
   * @returns how it ended: `passed` or `failed`, with the expected and actual texts.
   * @throws JsonPathUnsupportedException when the path is outside the subset.
   */
  evaluate(
    assertion: IMonitorAssertionConfig,
    exchange: IMonitorHttpExchange,
    scope: IVariableScope,
    redaction: IRedactionSet,
  ): IMonitorAssertionResult {
    const source = assertion.source ?? AssertionSource.status;
    const operator = assertion.is ?? ComparisonOperator.equals;
    const expected = this.resolveExpected(assertion.value, scope);
    const actual = this.responseValue.read(source, exchange, assertion.path, assertion.name);
    const holds = this.decide(assertion, exchange, actual, expected);
    const expectedText = this.redactor.redact(
      [operator, expected === undefined ? '' : JSON.stringify(expected)].join(' ').trim(),
      redaction,
    );
    const actualText = this.redactor.redact(
      this.describeActual(operator, actual, expected),
      redaction,
    );
    return {
      description: this.describe(assertion, source, expectedText),
      status: holds ? MonitorStepStatus.passed : MonitorStepStatus.failed,
      expected: this.cap(expectedText),
      actual: this.cap(actualText),
    };
  }

  /**
   * The templated `value`; only a string carries templates. A value that is one template and nothing else, and that
   * resolves to a finite decimal, is that number (2026-12-12), so `equals` compares it as one, as Runscope's
   * `equal_number` with `{{count}}` does.
   */
  private resolveExpected(value: ExpectedValue, scope: IVariableScope): ExpectedValue {
    if (typeof value !== 'string') {
      return value;
    }
    const text = this.templates.resolve(value, scope).text;
    const asNumber = wholeTemplatePattern.test(value)
      ? this.comparison.readNumber(text)
      : undefined;
    return asNumber ?? text;
  }

  /** Whether the comparison holds; a header `equals` goes through the value matcher. */
  private decide(
    assertion: IMonitorAssertionConfig,
    exchange: IMonitorHttpExchange,
    actual: JsonValue | undefined,
    expected: ExpectedValue,
  ): boolean {
    const operator = assertion.is ?? ComparisonOperator.equals;
    if (assertion.source === AssertionSource.header && operator === ComparisonOperator.equals) {
      const values = this.responseValue.readHeaderValues(exchange, assertion.name ?? '');
      return this.valueMatcher.describeMismatch({ equals: String(expected) }, values, []) === null;
    }
    return this.comparison.holds(operator, actual, expected);
  }

  /** What was asserted, such as `json $.id equals 42`. */
  private describe(
    assertion: IMonitorAssertionConfig,
    source: AssertionSource,
    expectedText: string,
  ): string {
    const selector = assertion.path ?? assertion.name;
    return [source, selector, expectedText].filter((part) => part !== undefined).join(' ');
  }

  /** The actual as JSON text; `missing` when there is none; flags a non-number an ordering operator met. */
  private describeActual(
    operator: ComparisonOperator,
    actual: JsonValue | undefined,
    expected: ExpectedValue,
  ): string {
    const text = actual === undefined ? 'missing' : JSON.stringify(actual);
    const isNotNumber =
      this.comparison.readNumber(actual) === undefined ||
      this.comparison.readNumber(expected) === undefined;
    return this.comparison.isOrdering(operator) && isNotNumber ? `${text} (not a number)` : text;
  }

  /** At most {@link maxTextLength} characters; a cut text ends in an ellipsis. */
  private cap(text: string): string {
    return text.length > maxTextLength ? `${text.slice(0, maxTextLength - 1)}…` : text;
  }
}
