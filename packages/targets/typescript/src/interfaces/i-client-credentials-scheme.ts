import type { ICredentialReference } from './i-credential-reference.js';

/**
 * An OAuth2 security scheme with a client-credentials token URL, resolved for writing (F11 contract
 * 6, protocol task 45): the names the client gives it and the options its credentials are read
 * from, as `OAuthClientCredentialsService` resolves and writes it.
 */
export interface IClientCredentialsScheme {
  /** The scheme's name in `components.securitySchemes`, which the doc comments quote. */
  schemeName: string;
  /** The token endpoint, as the spec writes it. */
  tokenUrl: string;
  /** The scheme's helper, as `TypeScriptNamingService.toAuthHelperName` names it, for example `oAuth`. */
  helperName: string;
  /**
   * The scheme's `__security` key, as `TypeScriptNamingService.toSecurityRequirementKey` names it,
   * which also names its token manager field, for example `#oAuthTokens`.
   */
  requirementKey: string;
  /** The `Authorization` prefix, `Bearer` unless `scheme_keyword` replaces it, escaped for a template literal. */
  authorizationKeyword: string;
  /** The scopes the root security list asks of the scheme, sent when no `__security` says otherwise (UNCONFIRMED). */
  rootScopes: readonly string[];
  /** The option that holds the client id. */
  clientId: ICredentialReference;
  /** The option that holds the client secret. */
  clientSecret: ICredentialReference;
}
