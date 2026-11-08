/**
 * One flow of an `oauth2` security scheme, under `flows.<flowName>`.
 */
export interface IOpenApiOAuthFlow {
  /** The authorization endpoint, for the implicit and authorization-code flows. */
  authorizationUrl?: string;
  /** The token endpoint, which every flow except implicit needs. Absolute or relative to the server. */
  tokenUrl?: string;
  /** The endpoint that refreshes a token. */
  refreshUrl?: string;
  /** The scopes the flow offers, each with its description. */
  scopes?: Record<string, string>;
}
