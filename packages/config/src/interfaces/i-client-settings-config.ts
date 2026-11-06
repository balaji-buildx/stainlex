import type { IClientOptionConfig } from './i-client-option-config.js';
import type { IJsonObject } from './i-json-value.js';

/**
 * The `client_settings` section of `stainless.yml`, as far as stainlex reads it.
 *
 * @remarks
 * Only the honoured keys are modelled. Its other keys (`default_retries`, `default_timeout`, …) are
 * still accepted by the schema and are reported by `UnhonouredKeyReportService` until a feature reads
 * them.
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
}
