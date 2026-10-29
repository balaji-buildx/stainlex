/**
 * One entry of `components.securitySchemes`: a scheme, or a `$ref` to one.
 */
export interface IOpenApiSecurityScheme {
  $ref?: string;
  /** `apiKey`, `http`, `oauth2` or `openIdConnect`. Required unless the entry is a `$ref`. */
  type?: string;
  description?: string;
  /** The HTTP authentication scheme, for `type: http`. */
  scheme?: string;
  bearerFormat?: string;
  /** The header, query or cookie name, for `type: apiKey`. */
  name?: string;
  /** `header`, `query` or `cookie`, for `type: apiKey`. */
  in?: string;
}
