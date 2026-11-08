/**
 * One scheme a security alternative requires, with the scopes it asks for (F11).
 */
export interface ISecurityRequirementModel {
  /** The scheme's name in `components.securitySchemes` (or the config's `security_schemes`). */
  schemeName: string;
  /** The scopes the requirement lists for the scheme, in the order written. Empty for a non-OAuth2 scheme. */
  scopes: readonly string[];
}
