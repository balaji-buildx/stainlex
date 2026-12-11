import type { JsonValue } from '@stainlex/config';

import { scriptLiteralPattern, urlUserInfoPattern } from '../constants/monitor-literal.constant.js';
import type { ILiteralCandidate } from '../interfaces/i-literal-candidate.js';

/**
 * Finds the string literals inside a URL, a script or a JSON value and puts each back as a replacer returns it, so
 * the Runscope importer can move a secret out of the middle of a value (design §11).
 */
export class LiteralRewriterService {
  /**
   * Rewrites a URL's user info and query values.
   *
   * @param url - the URL as written.
   * @param segments - the path to the URL; every literal of it is filed there.
   * @param replace - returns the text a literal is written as.
   * @returns the URL with the user (named `''`), the password (named `password`) and each `name=value` query value
   *   (named by its parameter) replaced; the scheme, host, path and fragment unchanged.
   */
  rewriteUrl(
    url: string,
    segments: readonly string[],
    replace: (candidate: ILiteralCandidate) => string,
  ): string {
    const hashIndex = url.includes('#') ? url.indexOf('#') : url.length;
    const beforeFragment = url.slice(0, hashIndex);
    const queryIndex = beforeFragment.includes('?')
      ? beforeFragment.indexOf('?')
      : beforeFragment.length;
    const base = this.rewriteUserInfo(beforeFragment.slice(0, queryIndex), segments, replace);
    if (queryIndex === beforeFragment.length) {
      return `${base}${url.slice(hashIndex)}`;
    }
    const query = beforeFragment
      .slice(queryIndex + 1)
      .split('&')
      .map((pair) => this.rewriteQueryPair(pair, segments, replace))
      .join('&');
    return `${base}?${query}${url.slice(hashIndex)}`;
  }

  /**
   * Rewrites each string literal of a script.
   *
   * @param source - the script as written.
   * @param segments - the path to the script; every literal of it is filed there.
   * @param replace - returns the text a literal is written as; each literal is named `''`.
   * @returns the script with each literal's text replaced inside its own quotes.
   */
  rewriteScript(
    source: string,
    segments: readonly string[],
    replace: (candidate: ILiteralCandidate) => string,
  ): string {
    return source.replaceAll(
      scriptLiteralPattern,
      (literal: string, single: string | undefined, double: string | undefined) => {
        const quote = literal.charAt(0);
        const value = single ?? double ?? '';
        return `${quote}${replace({ name: '', value, segments })}${quote}`;
      },
    );
  }

  /**
   * Rewrites every string leaf of a JSON value.
   *
   * @param value - the JSON value.
   * @param name - the name a top-level string is filed under; `''` for none.
   * @param segments - the path to the value.
   * @param replace - returns the text a literal is written as.
   * @returns a copy with each string replaced; a string is named by the nearest object key above it and filed at its
   *   own path. Numbers, booleans and `null` are unchanged.
   */
  rewriteJson(
    value: JsonValue,
    name: string,
    segments: readonly string[],
    replace: (candidate: ILiteralCandidate) => string,
  ): JsonValue {
    if (typeof value === 'string') {
      return replace({ name, value, segments });
    }
    if (typeof value !== 'object' || value === null) {
      return value;
    }
    const isArray = Array.isArray(value);
    const members = Object.entries(value).map(([key, member]): [string, JsonValue] => [
      key,
      this.rewriteJson(member, isArray ? name : key, [...segments, key], replace),
    ]);
    return isArray ? members.map(([, member]) => member) : Object.fromEntries(members);
  }

  /**
   * Rewrites every string leaf of each member of an object, such as a step's `with`.
   *
   * @param record - the object.
   * @param segments - the path to it.
   * @param replace - returns the text a literal is written as.
   * @returns a copy, each member rewritten as {@link rewriteJson} does under its own key.
   */
  rewriteRecord(
    record: Readonly<Record<string, JsonValue>>,
    segments: readonly string[],
    replace: (candidate: ILiteralCandidate) => string,
  ): Record<string, JsonValue> {
    return Object.fromEntries(
      Object.entries(record).map(([key, member]) => [
        key,
        this.rewriteJson(member, key, [...segments, key], replace),
      ]),
    );
  }

  private rewriteQueryPair(
    pair: string,
    segments: readonly string[],
    replace: (candidate: ILiteralCandidate) => string,
  ): string {
    if (!pair.includes('=')) {
      return pair;
    }
    const name = pair.slice(0, pair.indexOf('='));
    const value = pair.slice(pair.indexOf('=') + 1);
    return `${name}=${replace({ name, value, segments })}`;
  }

  private rewriteUserInfo(
    base: string,
    segments: readonly string[],
    replace: (candidate: ILiteralCandidate) => string,
  ): string {
    const userInfo = urlUserInfoPattern.exec(base);
    if (userInfo === null) {
      return base;
    }
    const [whole, scheme = '', user = '', password] = userInfo;
    const rewrittenUser = replace({ name: '', value: user, segments });
    const rewrittenPassword =
      password === undefined ? '' : `:${replace({ name: 'password', value: password, segments })}`;
    return `${scheme}${rewrittenUser}${rewrittenPassword}@${base.slice(whole.length)}`;
  }
}
