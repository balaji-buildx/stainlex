import type { IPythonHttpLimitsConfig } from './i-python-http-limits-config.js';

/**
 * The `client_settings.python` section of `stainless.yml`: the client settings only the Python
 * SDK reads (F22).
 */
export interface IPythonClientSettingsConfig {
  /** The connection limits of the Python HTTP client. */
  readonly default_http_limits?: IPythonHttpLimitsConfig;
}
