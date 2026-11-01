/**
 * The `x-stainless-auth` block of a security scheme, in the config or the spec (F8, F11).
 */
export interface ISecuritySchemeAuthConfig {
  /** Replaces the `Bearer` or `Basic` prefix of the `Authorization` header, for example `Token`. */
  readonly scheme_keyword?: string;
  /** Basic auth only: `true` sends the credentials without base64 encoding. */
  readonly disable_base64?: boolean;
}
