import type { JsonValue } from '@stainlex/config';

import {
  scriptInterpolationPattern,
  scriptLiteralPattern,
  urlAuthorityPattern,
  urlUserInfoPattern,
} from '../constants/monitor-literal.constant.js';
import type { ILiteralCandidate } from '../interfaces/i-literal-candidate.js';

/**
 * Finds the string literals inside a URL, a script or a JSON value and puts each back as a replacer returns it, so
 * the Runscope importer can move a secret out of the middle of a value (design §11).
 */
export class LiteralRewriterService {
  /**
   * Rewrites every literal part of a URL or a request path.
   *
   * @param url - the URL or path as written.
   * @param segments - the path to the URL; every literal of it is filed there.
   * @param replace - returns the text a literal is written as.
   * @returns the URL with the user (named `''`), the password (named `password`), each path segment (named `''`),
   *   each `name=value` query value (named by its parameter), each bare query token and the fragment (named `''`)
   *   replaced; the scheme and host unchanged.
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
    const base = this.rewriteBase(beforeFragment.slice(0, queryIndex), segments, replace);
    const query = beforeFragment
      .slice(queryIndex + 1)
      .split('&')
      .map((pair) => this.rewriteQueryPair(pair, segments, replace))
      .join('&');
    const fragment = replace({ name: '', value: url.slice(hashIndex + 1), segments });
    const hasQuery = queryIndex < beforeFragment.length;
    const hasFragment = hashIndex < url.length;
    return `${base}${hasQuery ? `?${query}` : ''}${hasFragment ? `#${fragment}` : ''}`;
  }

  /**
   * Rewrites a form-encoded text body pair by pair, as {@link rewriteUrl} does a query string.
   *
   * @param body - the body as written, `name=value&…`.
   * @param segments - the path to the body; every literal of it is filed there.
   * @param replace - returns the text a literal is written as.
   * @returns the body with each `name=value` value named by its key and each bare token named `''` replaced.
   */
  rewriteForm(
    body: string,
    segments: readonly string[],
    replace: (candidate: ILiteralCandidate) => string,
  ): string {
    return body
      .split('&')
      .map((pair) => this.rewriteQueryPair(pair, segments, replace))
      .join('&');
  }

  /**
   * Rewrites each string literal of a script.
   *
   * @param source - the script as written.
   * @param segments - the path to the script; every literal of it is filed there.
   * @param replace - returns the text a literal is written as; each literal is named `''`.
   * @returns the script with each quoted literal's text replaced inside its own quotes, and each literal chunk of a
   *   template literal replaced between its `${…}` parts; a `${…}` part's code stays, only the string literals
   *   inside it are rewritten the same way.
   */
  rewriteScript(
    source: string,
    segments: readonly string[],
    replace: (candidate: ILiteralCandidate) => string,
  ): string {
    return source.replaceAll(
      scriptLiteralPattern,
      (
        literal: string,
        single: string | undefined,
        double: string | undefined,
        template: string | undefined,
      ) => {
        const quote = literal.charAt(0);
        const chunks =
          template === undefined
            ? [single ?? double ?? '']
            : template.split(scriptInterpolationPattern);
        const text = chunks
          .map((chunk, index) =>
            index % 2 === 0
              ? replace({ name: '', value: chunk, segments })
              : this.rewriteScript(chunk, segments, replace),
          )
          .join('');
        return `${quote}${text}${quote}`;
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
      return replace({ name: '', value: pair, segments });
    }
    const name = pair.slice(0, pair.indexOf('='));
    const value = pair.slice(pair.indexOf('=') + 1);
    return `${name}=${replace({ name, value, segments })}`;
  }

  /** The user info and each path segment; the scheme and host stay. */
  private rewriteBase(
    base: string,
    segments: readonly string[],
    replace: (candidate: ILiteralCandidate) => string,
  ): string {
    const withUserInfo = this.rewriteUserInfo(base, segments, replace);
    const authority = urlAuthorityPattern.exec(withUserInfo)?.[0] ?? '';
    const path = withUserInfo
      .slice(authority.length)
      .split('/')
      .map((segment) => replace({ name: '', value: segment, segments }))
      .join('/');
    return `${authority}${path}`;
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
