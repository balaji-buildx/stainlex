import type { JsonValue } from '@stainlex/config';

import type { IOpenApiOAuthFlow } from './i-openapi-oauth-flow.js';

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
  /** The OAuth flows by name (`clientCredentials`, `authorizationCode`, `implicit`, `password`), for `type: oauth2`. */
  flows?: Record<string, IOpenApiOAuthFlow>;
  /**
   * Stainless additions to the scheme, `{scheme_keyword?, disable_base64?}` (F8, F11). Plain JSON,
   * because its shape is checked where it is read.
   */
  'x-stainless-auth'?: JsonValue;
}
