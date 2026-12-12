/**
 * The metadata server's answer for an access token (G18); only the members the provider reads.
 */
export interface IGcpTokenResponse {
  /** The OAuth access token. */
  access_token: string;
  /** How many seconds the token lives. */
  expires_in: number;
}
