/**
 * One entry of `components.securitySchemes`.
 */
export interface IOpenApiSecurityScheme {
  /** `apiKey`, `http`, `oauth2` or `openIdConnect`. */
  type: string;
  description?: string;
  /** The HTTP authentication scheme, for `type: http`. */
  scheme?: string;
  bearerFormat?: string;
  /** The header, query or cookie name, for `type: apiKey`. */
  name?: string;
  /** `header`, `query` or `cookie`, for `type: apiKey`. */
  in?: string;
}
