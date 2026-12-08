import type { IClientOptionConfig } from './i-client-option-config.js';
import type { IDefaultRetriesConfig } from './i-default-retries-config.js';
import type { IIdempotencyConfig } from './i-idempotency-config.js';
import type { IJsonObject } from './i-json-value.js';
import type { IPythonClientSettingsConfig } from './i-python-client-settings-config.js';

/**
 * The `client_settings` section of `stainless.yml`, as far as stainlex reads it.
 *
 * @remarks
 * Only the honoured keys are modelled. Its other keys (`response_headers`, …)
 * are still accepted by the schema and are reported by `UnhonouredKeyReportService` until a feature
 * reads them.
 */
export interface IClientSettingsConfig {
  /** The extra client constructor arguments, such as an API key, by option name. */
  readonly opts?: Record<string, IClientOptionConfig>;
  /** The client class name, before casing; `organization.name` when unset (F10). */
  readonly default_client_name?: string;
  /** The prefix of the client's own environment variables, before casing; `organization.name` when unset (F10). */
  readonly default_env_prefix?: string;
  /**
   * The headers sent on every request, by name (F10). The schema accepts any value; the SDK model
   * takes only strings.
   */
  readonly default_headers?: IJsonObject;
  /**
   * The default timeout of one attempt: milliseconds or an ISO 8601 duration such as `PT60S` (F12).
   * The schema checks only the type; the SDK model parses the value (`DurationService`).
   */
  readonly default_timeout?: number | string;
  /** The generated client's retry policy (F12). */
  readonly default_retries?: IDefaultRetriesConfig;
  /** How the generated client sends idempotency keys (F12). */
  readonly idempotency?: IIdempotencyConfig;
  /** The variable the client has in README examples; `client` when unset (F34). */
  readonly default_client_example_name?: string;
  /**
   * Whether the generated client leaves out the platform headers, `X-Stainless-Retry-Count` and
   * `X-Stainless-Timeout` (F18); `false` when unset.
   */
  readonly omit_stainless_headers?: boolean;
  /** The settings only the Python SDK reads (F22). */
  readonly python?: IPythonClientSettingsConfig;
}
