import type { IClientOptionConfig } from './i-client-option-config.js';

/**
 * The `client_settings` section of `stainless.yml`, as far as M0 reads it.
 *
 * @remarks
 * Only `opts` is modelled. Its other keys (`default_client_name`, `default_retries`, …) are still
 * accepted by the schema and are reported by `UnhonouredKeyReportService` until a feature reads them.
 */
export interface IClientSettingsConfig {
  /** The extra client constructor arguments, such as an API key, by option name. */
  readonly opts?: Record<string, IClientOptionConfig>;
}
