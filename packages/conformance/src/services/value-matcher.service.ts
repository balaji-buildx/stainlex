import { matcherPatternFlags } from '../constants/scenario-patterns.constant.js';
import type { IValueMatcher } from '../interfaces/i-value-matcher.js';

/**
 * Evaluates a scenario's value matchers, the one rule set for request headers, request query
 * parameters and response headers (unconfirmed name).
 *
 * @remarks
 * Every matcher runs against a list of values, so headers and query parameters share one rule set:
 * - a header is `[]` when absent, else `[value]` (the server joins a repeated header with `, `);
 * - a query parameter is `URLSearchParams.getAll(name)`.
 *
 * Over that list, `present` needs at least one value and `absent` none; `equals` and `pattern` need
 * exactly one value that equals, or matches; `sameAs` needs the whole list to equal the same name's
 * list on recorded request `n` (arrival order), so it also passes when both lack the name. Every
 * `pattern` is compiled with {@link matcherPatternFlags}, as the loader compiles it, so load time and
 * compare time agree. No Node built-in: the monitor's assertions run this on Cloudflare Workers too (M16 task 1009).
 */
export class ValueMatcherService {
  /**
   * Reads a header as a matcher's value list.
   *
   * @param headers - a recorded request's or a reported response's headers, by lower-case name, or
   *   `undefined` when a `sameAs` index names no recorded request.
   * @param name - the lower-case header name.
   * @returns `[]` when the header is absent, else its one (possibly joined) value.
   */
  readHeaderValues(headers: Readonly<Record<string, string>> | undefined, name: string): string[] {
    const value = headers?.[name];
    return value === undefined ? [] : [value];
  }

  /**
   * Reads a query parameter as a matcher's value list.
   *
   * @param rawQuery - a recorded request's text after `?`, or `undefined` when a `sameAs` index names
   *   no recorded request.
   * @param name - the parameter name.
   * @returns every decoded value of `name`, in order.
   */
  readQueryValues(rawQuery: string | undefined, name: string): string[] {
    return new URLSearchParams(rawQuery ?? '').getAll(name);
  }

  /**
   * Evaluates one matcher.
   *
   * @param matcher - the matcher; exactly one key is set.
   * @param values - the value list it runs against.
   * @param sameAsValues - the value list of the request `sameAs` names; read only for `sameAs`.
   * @returns `null` when the matcher holds, else the clause `expected …, got …` for a failure sentence.
   */
  describeMismatch(
    matcher: IValueMatcher,
    values: readonly string[],
    sameAsValues: readonly string[],
  ): string | null {
    const isMet =
      matcher.sameAs === undefined
        ? this.isMet(matcher, values)
        : values.length === sameAsValues.length &&
          values.every((value, index) => value === sameAsValues[index]);
    if (isMet) {
      return null;
    }
    return `expected ${this.describeExpected(matcher, sameAsValues)}, got ${this.renderValues(values)}`;
  }

  /**
   * Renders a value list for a failure sentence.
   *
   * @param values - the values.
   * @returns `no value`, one quoted value such as `'k1'`, or a quoted list such as `['1', '2']`.
   */
  renderValues(values: readonly string[]): string {
    const quoted = values.map((value) => `'${value}'`);
    if (quoted.length <= 1) {
      return quoted[0] ?? 'no value';
    }
    return `[${quoted.join(', ')}]`;
  }

  /** Whether a matcher other than `sameAs` holds over `values`. */
  private isMet(matcher: IValueMatcher, values: readonly string[]): boolean {
    const single = values.length === 1 ? values[0] : undefined;
    if (matcher.equals !== undefined) {
      return single === matcher.equals;
    }
    if (matcher.pattern !== undefined) {
      return single !== undefined && new RegExp(matcher.pattern, matcherPatternFlags).test(single);
    }
    return matcher.present === undefined ? values.length === 0 : values.length > 0;
  }

  /** What a matcher expects, worded for the failure sentence. */
  private describeExpected(matcher: IValueMatcher, sameAsValues: readonly string[]): string {
    if (matcher.sameAs !== undefined) {
      return `the value of request ${matcher.sameAs} (${this.renderValues(sameAsValues)})`;
    }
    if (matcher.equals !== undefined) {
      return `'${matcher.equals}'`;
    }
    if (matcher.pattern !== undefined) {
      return `a match for /${matcher.pattern}/`;
    }
    return matcher.present === undefined ? 'no value' : 'a value';
  }
}
