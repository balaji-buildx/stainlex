import type { ISecuritySchemeAuthConfig } from './i-security-scheme-auth-config.js';

/**
 * One `security_schemes.<name>` entry: a scheme definition written as in OpenAPI (F11).
 *
 * @remarks
 * Only `x-stainless-auth` is modelled; the OpenAPI keys stay in the runtime object and are reported
 * as not yet honoured.
 */
export interface ISecuritySchemeConfig {
  /** Stainless additions to the scheme, which win over the spec's (F8). */
  readonly 'x-stainless-auth'?: ISecuritySchemeAuthConfig;
}
