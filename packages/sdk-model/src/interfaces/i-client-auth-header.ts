/**
 * A header the client sends through an auth scheme a client option binds (F11, OD-59 follow-up).
 */
export interface IClientAuthHeader {
  /** The name of the scheme that sends it, as the spec or the config's `security_schemes` writes it. */
  schemeName: string;
  /** The header's name, the scheme's `name`, for example `X-Api-Key`. */
  headerName: string;
}
