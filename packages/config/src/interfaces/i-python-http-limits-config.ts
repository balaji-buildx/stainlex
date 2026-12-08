/**
 * The `client_settings.python.default_http_limits` section of `stainless.yml`: the connection
 * limits of the Python HTTP client (F22).
 */
export interface IPythonHttpLimitsConfig {
  /** The size of the connection pool. */
  readonly max_connections?: number;
  /** How many idle connections are kept alive. */
  readonly max_keepalive_connections?: number;
  /** The seconds an idle connection is kept alive. */
  readonly keepalive_expiry?: number;
}
