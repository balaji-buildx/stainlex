import type { IConformanceNamePair } from '@stainlex/writer-kit';

/**
 * The client options every TypeScript SDK client takes besides the model's own, in their neutral
 * spellings (D77), mapped to the runtime's member names.
 *
 * @remarks
 * - The member names are the runtime's own, cited to `@anthropic-ai/sdk` 0.85.0 `src/client.ts:252-330`
 *   (the `ClientOptions` interface), never re-cased from the neutral name.
 * - `environment` is the name `ClientClassService` writes for the environment option.
 * - A name the SDK runtime does not have yet is still mapped: the SDK ignores it, and the scenario
 *   that sets it decides what that means.
 */
export const builtInClientOptionNames: readonly IConformanceNamePair[] = [
  { neutral: 'base_url', target: 'baseURL' },
  { neutral: 'environment', target: 'environment' },
  { neutral: 'timeout', target: 'timeout' },
  { neutral: 'max_retries', target: 'maxRetries' },
  { neutral: 'fetch_options', target: 'fetchOptions' },
  { neutral: 'default_headers', target: 'defaultHeaders' },
  { neutral: 'default_query', target: 'defaultQuery' },
  { neutral: 'dangerously_allow_browser', target: 'dangerouslyAllowBrowser' },
  { neutral: 'log_level', target: 'logLevel' },
];

/**
 * The per-request options of a TypeScript SDK method, in their neutral spellings (D77), mapped to
 * the runtime's member names.
 *
 * @remarks
 * - The member names are the runtime's own, cited to `@anthropic-ai/sdk` 0.85.0
 *   `src/internal/request-options.ts` (the `RequestOptions` type). A name the SDK runtime does not
 *   have yet is still mapped, as for the client options.
 * - `reconnect` is not a Stainless key: it is the harness's neutral name for the `reconnect` member of
 *   stainlex's own `WebSocketConnectionOptions` (`runtime/src/core/websocket.ts`, task 76), which the
 *   driver's `webSocketSession` mode passes with the request options (M2b task 65).
 */
export const builtInRequestOptionNames: readonly IConformanceNamePair[] = [
  { neutral: 'query', target: 'query' },
  { neutral: 'body', target: 'body' },
  { neutral: 'headers', target: 'headers' },
  { neutral: 'timeout', target: 'timeout' },
  { neutral: 'max_retries', target: 'maxRetries' },
  { neutral: 'fetch_options', target: 'fetchOptions' },
  { neutral: 'idempotency_key', target: 'idempotencyKey' },
  { neutral: 'reconnect', target: 'reconnect' },
];
