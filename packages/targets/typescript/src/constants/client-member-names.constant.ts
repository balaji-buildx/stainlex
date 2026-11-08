import { clientHttpHelperMethods } from './client-http-helpers.constant.js';

/**
 * The members every generated client inherits from its base class besides its options and
 * resources: the resolved defaults, `logger` and `logLevel` (F18, task 34) and `fetchOptions` (F18,
 * task 33), the options they were
 * resolved from (`_options`), the constructor, `withOptions`, `defaultQuery` (task 26), the
 * authentication and request machinery (`authQuery`, protocol task 42, whether or not the client
 * writes it), the idempotency header field and `defaultIdempotencyKey` (F12, task 29, whether or
 * not the SDK sets a header), `getUserAgent` (F18, task 32), one HTTP helper per method and the
 * page-list helpers (F13, D62). A `$client` method with one of these names would replace one, or
 * clash with a private one, so it is refused. The per-scheme auth helpers are named after the
 * client's security schemes and are listed with them.
 */
export const clientMemberNames: readonly string[] = [
  'baseURL',
  'maxRetries',
  'timeout',
  'logger',
  'logLevel',
  'fetchOptions',
  'fetch',
  '_options',
  'constructor',
  'withOptions',
  'defaultQuery',
  'validateHeaders',
  'authHeaders',
  'authQuery',
  'stringifyQuery',
  'idempotencyHeader',
  'defaultIdempotencyKey',
  'getUserAgent',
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

/**
 * The members a client with an OAuth2 client-credentials scheme also inherits: the 401 replay of
 * F11 contract 6 (protocol task 44). Only such a client has them, so only there do they take a name
 * (task 44 review I1). `ClientMemberShapeService` adds them to `clientMemberNames` for it.
 */
export const tokenReplayMemberNames: readonly string[] = ['replayWithFreshToken'];

/**
 * The names the client constructor already takes besides the members of the client class:
 * `ClientOptions.environment` and `ClientOptions.defaultHeaders` (task 26); `opts`, the binding the
 * constructor gathers its other options in; `environmentURL`, the local the server variables are
 * filled into (task 25); and the names the constructor body reads to resolve the log level and
 * logger (F18, task 34): the module constants `logEnvName` and `defaultLogLevel`, the imports
 * `readLogLevel` and `readEnv` (which the options' own defaults also call; task 34 review finding 5)
 * and the global `console`; and `dangerouslyAllowBrowser`, the browser opt-in a `dangerous_allow`
 * client takes (F21, M2c task 117). An option with one of these names would declare
 * `environment` twice in `ClientOptions`, bind `opts` or `environmentURL` twice, or shadow a name the
 * constructor body reads, so it is refused. Resources and `$client` methods may use them: none is a
 * member of the class (task 22 review; UNCONFIRMED against Stainless, owner F21).
 *
 * @remarks
 * Each is refused whatever the config: `environment` also for a client with no environments, which
 * has no such option, and `environmentURL` also without server variables. Refusing more than needed
 * is safe; it never writes a client that does not compile.
 */
export const constructorOptionNames: readonly string[] = [
  'environment',
  'defaultHeaders',
  'opts',
  'environmentURL',
  'logEnvName',
  'defaultLogLevel',
  'readLogLevel',
  'console',
  'readEnv',
  'dangerouslyAllowBrowser',
];
