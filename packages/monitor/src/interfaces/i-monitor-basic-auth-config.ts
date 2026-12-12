/**
 * Basic auth built at run time (F48, 2026-12-12): the request sends `Authorization: Basic` and the base64 of the
 * resolved username and password joined by `:`. Both are templates, so `{{name}}` and `{{env.NAME}}` work.
 */
export interface IMonitorBasicAuthConfig {
  /** The user, templated. */
  username: string;
  /** The password, templated; a literal one is a secret, so write `{{env.NAME}}` or a variable. */
  password: string;
}
