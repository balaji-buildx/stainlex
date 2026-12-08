/**
 * The named slots of the client base template, `runtime/src/client-base.ts` (D71): the sites where
 * the per-SDK code goes, which `ClientBaseTemplateService.fillTemplate` fills from the SDK model.
 *
 * @remarks
 * The members are the slots of the M2a slot table (`m2a-client-plan-v1.md`) that task 22 writes. Each
 * later slot is added here and to the template in the task that first needs it, so every member has
 * exactly one marker in the template after every commit. A block slot is the pair of line comments
 * `// @stainlex-slot <name>` and `// @stainlex-slot-end`; a value slot is a block comment holding
 * `@stainlex-slot <name>`, followed by a stand-in literal.
 */
export enum ClientBaseSlot {
  /** Block: the generated imports, after the template's own. */
  clientImports = 'clientImports',
  /** Block: the `environments` map and `type Environment`, before `ClientOptions`. */
  environments = 'environments',
  /** Block: the first members of `ClientOptions`, one per option, then `environment`. */
  clientOptions = 'clientOptions',
  /** Block: the doc comment of `ClientOptions.maxRetries`, with its `@default` (OD-10). */
  maxRetriesDoc = 'maxRetriesDoc',
  /** Block: the first instance fields, one per option. */
  optionFields = 'optionFields',
  /** Block: the constructor's doc comment, one `@param` per option with its default (OD-10). */
  constructorDoc = 'constructorDoc',
  /** Block: the constructor's destructuring pattern, with `readEnv('<ENV>')` per option. */
  constructorOptions = 'constructorOptions',
  /** Block: the checks that throw when a required option is missing. */
  requiredChecks = 'requiredChecks',
  /** Block: the Ambiguous URL check and `const options`. */
  baseUrl = 'baseUrl',
  /** Block: the body of `#baseURLOverridden`, whether the base URL is not the environment's. */
  baseUrlOverridden = 'baseUrlOverridden',
  /** Block: the option assignments at the end of the constructor. */
  optionAssignments = 'optionAssignments',
  /**
   * Block: the `idempotencyHeader` field, with the header from `idempotencyHeader` as its value
   * when the SDK sets one (F12 contract 7; M2a task 29).
   */
  idempotencyHeader = 'idempotencyHeader',
  /** Value: `static DEFAULT_TIMEOUT`, from `timeoutMs`. */
  defaultTimeout = 'defaultTimeout',
  /** Value: the `maxRetries` default, from `retryPolicy.maxRetries`. */
  defaultMaxRetries = 'defaultMaxRetries',
  /** Value: the first backoff delay in seconds, from `retryPolicy`. */
  initialRetryDelay = 'initialRetryDelay',
  /** Value: the longest backoff delay in seconds, from `retryPolicy`. */
  maxRetryDelay = 'maxRetryDelay',
  /**
   * Value: the environment variable the log level is read from, `'<PREFIX>_LOG'`, from the client's
   * environment variable prefix (F18 contract 8; M2a task 34).
   */
  logEnvName = 'logEnvName',
  /**
   * Block: the instance fields the credentials need, before the constructor: `#redactedLogNames`,
   * the API-key header and query names a log line writes as `***` (N5; M2a task 34), in every SDK;
   * then an OAuth2 client-credentials scheme's token manager, and the record of the token each call
   * sent, which the 401 replay reads (F11 contract 6), written only for such a scheme (protocol task
   * 45). Unconfirmed name.
   */
  authFields = 'authFields',
  /**
   * Block: in `makeRequest`, after a response that is not ok, the branch that replays a call whose
   * OAuth2 token a 401 rejected (`replayWithFreshToken`, written in `authMembers`). Empty unless the
   * client has an OAuth2 client-credentials scheme, so no other SDK carries the replay (protocol task
   * 44 review I1). Empty until protocol task 45. Unconfirmed name.
   */
  authReplay = 'authReplay',
  /**
   * Block: `validateHeaders`, `authHeaders` and one helper per security scheme; with an OAuth2
   * client-credentials scheme, also `replayWithFreshToken` (protocol task 44).
   */
  authMembers = 'authMembers',
  /**
   * Block: inside `buildRequest`'s call of `buildURL`, the expression that lays the credentials sent
   * in the query (`await this.authQuery(options)`) under the default query and the call's own, then
   * `??` before the call's query. Empty unless a security scheme sends its key in the query
   * (protocol task 42, X4).
   */
  authQuery = 'authQuery',
  /**
   * Block: what `withOptions` carries to the copy after `_options`: the base URL when it was given
   * rather than taken from an environment, and every option's resolved value.
   */
  withOptionsCarry = 'withOptionsCarry',
  /**
   * Block: the body of `defaultQuery()`: the options sent as query parameters, then the
   * `defaultQuery` option (F10 contract 6).
   */
  defaultQuery = 'defaultQuery',
  /**
   * Block: the entries of the client's own header group: `Accept`, the `User-Agent`, the retry
   * visibility headers and the platform headers unless `omit_stainless_headers` drops them, the
   * configured default headers, then the options sent as headers, a later one of the same name
   * replacing an earlier one (F10 contracts 6 and 7, F18 contracts 9 and 10). The fill reads
   * `buildHeaders`' `retryCount` and `options`.
   */
  defaultHeaders = 'defaultHeaders',
  /**
   * Block: the private `#assertBrowserAllowed` method, after the constructor, which throws
   * `<Client>Error` when the client is built in a browser-like environment, unless
   * `dangerouslyAllowBrowser: true` under `dangerous_allow` (F21 acceptance 6; M2c task 117). Empty
   * under `allow`. The constructor's call of it is written with `requiredChecks`, and the option
   * with `clientOptions`, so an `allow` SDK carries neither.
   */
  browserGuard = 'browserGuard',
  /** Block: `static <Client> = this` and the error classes. */
  statics = 'statics',
  /**
   * Block: the import of `PagePromise` and `AbstractPage`, kept as written in an SDK with a
   * pagination scheme and empty in one with none, which uses neither (H-M7 11).
   */
  paginationImport = 'paginationImport',
  /**
   * Block: `getAPIList` and `requestAPIList`, kept as written in an SDK with a pagination scheme and
   * empty in one with none: H and I have neither, and AN, G, B, C and F, which page, have both
   * (H-M7 11).
   */
  listMethods = 'listMethods',
  /**
   * Block: the class's doc comment. Kept as written for `Base<Client>` under `enable_treeshaking`;
   * without it the class is the client class itself, so it carries the client's description (H-M7 13).
   */
  clientClassDoc = 'clientClassDoc',
  /**
   * Block: the client class's own members, its resources and its own methods, at the end of the class.
   * Empty under `enable_treeshaking`, where `<Client> extends Base<Client>` holds them; without it no
   * `Base<Client>` is written and the class is the client class (H, I, G, K, C, F and OA `cf810ed5`,
   * H-M7 13).
   */
  clientMembers = 'clientMembers',
}
