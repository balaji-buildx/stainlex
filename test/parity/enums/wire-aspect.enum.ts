/**
 * One thing a wire case compares between the real SDK and the generated SDK (parity gate plan §2).
 *
 * @remarks
 * A case lists only the aspects it is about, so a difference that a later milestone fixes (headers,
 * pagination) does not fail a case that is due now. Timing is never an aspect: backoff is jittered.
 */
export enum WireAspect {
  /** Method, path, sorted query and JSON body of every request, exactly. */
  request = 'request',
  /** How many requests reached the proxy, which is the retry count plus one. */
  attempts = 'attempts',
  /** The thrown error's class name and status, or that neither SDK threw. */
  error = 'error',
  /** The parsed result, compared as JSON. */
  result = 'result',
  /** The one per-request header the case adds, by value. */
  perRequestHeader = 'perRequestHeader',
  /** Every `X-Stainless-*` header; machine-varying values by presence only. */
  stainlessHeaders = 'stainlessHeaders',
  /**
   * The `user-agent` header: `<client class>/JS ` exactly, and the version after it by presence only,
   * because no config sets the SDK's release version (ruling N4).
   */
  userAgent = 'userAgent',
  /** The credential headers, `x-api-key` and `authorization`. */
  authHeaders = 'authHeaders',
  /** The API's own client headers, `anthropic-version` and `anthropic-beta`. */
  apiHeaders = 'apiHeaders',
}
