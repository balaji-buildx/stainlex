/**
 * One `security_schemes.<name>.flows.<flowName>` entry, written as in OpenAPI (F11).
 */
export interface IOAuthFlowConfig {
  /** The authorization endpoint, for the implicit and authorization-code flows. */
  readonly authorizationUrl?: string;
  /** The token endpoint, which every flow except implicit needs. */
  readonly tokenUrl?: string;
  /** The endpoint that refreshes a token. */
  readonly refreshUrl?: string;
  /** The scopes the flow offers, each with its description. */
  readonly scopes?: Readonly<Record<string, string>>;
}
