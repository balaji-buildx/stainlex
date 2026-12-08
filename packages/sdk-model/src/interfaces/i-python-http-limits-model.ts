/**
 * The connection limits of the Python HTTP client, from `client_settings.python.default_http_limits`
 * (F22). A limit the config does not set is absent: no default is applied here.
 */
export interface IPythonHttpLimitsModel {
  /** The size of the connection pool: `max_connections`. */
  maxConnections?: number;
  /** How many idle connections are kept alive: `max_keepalive_connections`. */
  maxKeepaliveConnections?: number;
  /** The seconds an idle connection is kept alive: `keepalive_expiry`. */
  keepaliveExpiry?: number;
}
