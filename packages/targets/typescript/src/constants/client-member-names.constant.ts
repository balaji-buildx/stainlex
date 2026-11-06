import { clientHttpHelperMethods } from './client-http-helpers.constant.js';

/**
 * The members every generated client inherits from its base class besides its options and
 * resources: the resolved defaults, the constructor, the authentication and request machinery, one
 * HTTP helper per method and the page-list helpers (F13, D62). A `$client` method with one of these
 * names would replace one, or clash with a private one, so it is refused. The per-scheme auth
 * helpers are named after the client's security schemes and are listed with them.
 */
export const clientMemberNames: readonly string[] = [
  'baseURL',
  'maxRetries',
  'timeout',
  'fetch',
  'constructor',
  'validateHeaders',
  'authHeaders',
  'stringifyQuery',
  'makeStatusError',
  'buildURL',
  'prepareOptions',
  'prepareRequest',
  'methodRequest',
  'request',
  'makeRequest',
  'getAPIList',
  'requestAPIList',
  'fetchWithTimeout',
  'shouldRetry',
  'retryRequest',
  'calculateDefaultRetryTimeoutMillis',
  'buildRequest',
  'buildHeaders',
  '_makeAbort',
  'buildBody',
  ...clientHttpHelperMethods,
];
