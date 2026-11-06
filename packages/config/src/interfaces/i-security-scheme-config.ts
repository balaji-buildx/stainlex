import type { IOAuthFlowConfig } from './i-oauth-flow-config.js';
import type { ISecuritySchemeAuthConfig } from './i-security-scheme-auth-config.js';

/**
 * One `security_schemes.<name>` entry: a scheme definition written as in OpenAPI (F11).
 *
 * @remarks
 * An entry that sets `type` replaces the spec scheme of that name whole; one holding only
 * `x-stainless-auth` overlays the spec scheme's (F8). The whole-replacement ruling is UNCONFIRMED
 * (D38): the reference says only that the entry replaces by name.
 */
export interface ISecuritySchemeConfig {
  /** `apiKey`, `http` or `oauth2`. */
  readonly type?: string;
  /** A note about the scheme. */
  readonly description?: string;
  /** The HTTP authentication scheme, for `type: http`. */
  readonly scheme?: string;
  /** A hint about the bearer token format. */
  readonly bearerFormat?: string;
  /** Where an API key is sent, for `type: apiKey`. */
  readonly in?: string;
  /** The header or query parameter that carries an API key. */
  readonly name?: string;
  /** The OAuth flows by name, for `type: oauth2`. */
  readonly flows?: Readonly<Record<string, IOAuthFlowConfig>>;
  /** Stainless additions to the scheme, which win over the spec's (F8). */
  readonly 'x-stainless-auth'?: ISecuritySchemeAuthConfig;
}
