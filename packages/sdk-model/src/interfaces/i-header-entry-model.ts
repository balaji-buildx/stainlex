/**
 * One header the client sends on every request, from `client_settings.default_headers` (F10 target
 * contract 7).
 */
export interface IHeaderEntryModel {
  /** The header name, exactly as the config writes it. */
  name: string;
  /** The header value. */
  value: string;
}
