import type { JsonValue } from '@stainlex/config';

import type { ResponseEnd } from '../enums/response-end.enum.js';
import type { IExpectedBody } from './i-expected-body.js';
import type { IValueMatcher } from './i-value-matcher.js';

/**
 * One request the server must record. Headers and query keys not listed are not checked.
 */
export interface IExpectedRequest {
  /** The HTTP method. */
  method: string;
  /** The request path, without the query. */
  path: string;
  /** The exact text after `?`; an empty string means no query. */
  rawQuery?: string;
  /** Matchers on `URLSearchParams.getAll(name)`, by parameter name. */
  query?: Record<string, IValueMatcher>;
  /** Matchers by lower-case header name. */
  headers?: Record<string, IValueMatcher>;
  /** The body. */
  body?: IExpectedBody;
  /** How the response to a `chunks` request must have ended; a request with none recorded fails it. */
  responseEnd?: ResponseEnd;
  /**
   * The client's messages on the accepted WebSocket, compared exactly; a request that was not upgraded
   * fails it.
   */
  webSocketMessages?: JsonValue[];
}
