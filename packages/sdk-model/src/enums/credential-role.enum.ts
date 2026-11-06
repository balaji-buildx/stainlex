/**
 * Which part of a security scheme's credentials a client option supplies (F11).
 *
 * @remarks
 * From `client_settings.opts.<name>.auth.role`, which spells the last two `client_id` and
 * `client_secret`. An option that names a scheme without a role supplies the `value`.
 */
export enum CredentialRole {
  /** The whole credential: a bearer token or an API key. */
  value = 'value',
  /** The user name of HTTP Basic (and digest) credentials. */
  username = 'username',
  /** The password of HTTP Basic (and digest) credentials. */
  password = 'password',
  /** The client id of OAuth2 client credentials. */
  clientId = 'clientId',
  /** The client secret of OAuth2 client credentials. */
  clientSecret = 'clientSecret',
}
