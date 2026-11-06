import type { ParameterLocation } from '../enums/parameter-location.enum.js';
import type { SecuritySchemeKind } from '../enums/security-scheme-kind.enum.js';

/**
 * One security scheme a client option supplies credentials for (F11).
 *
 * @remarks
 * Carried in the SDK model because a target writer never reads the spec: without it a writer could
 * not tell a bearer token from an API-key header.
 */
export interface ISecuritySchemeModel {
  /** The scheme's name in `components.securitySchemes`, as `IClientOptionModel.securitySchemeName` names it. */
  name: string;
  /**
   * The JSON pointer of its `components.securitySchemes` entry, which locates findings about it,
   * for example `/components/securitySchemes/BearerAuth`.
   */
  specPointer: string;
  /** How the credential is attached. */
  kind: SecuritySchemeKind;
  /** For an `apiKey` scheme, the header, query parameter or cookie name; otherwise `null`. */
  apiKeyName: string | null;
  /** For an `apiKey` scheme, where the key is sent; otherwise `null`. */
  apiKeyLocation: ParameterLocation | null;
  /**
   * For an OAuth2 scheme with a `clientCredentials` flow, that flow's `tokenUrl` as written (a
   * relative URL is resolved against the base URL at run time, UNCONFIRMED); otherwise `null`. An
   * OAuth2 scheme without it is sent its `value` option as a bearer token.
   */
  tokenUrl: string | null;
  /**
   * The `Authorization` prefix that replaces `Bearer` or `Basic`, from `x-stainless-auth`'s
   * `scheme_keyword` (the config's, else the spec's), or `null` for the default.
   */
  authKeyword: string | null;
  /** `x-stainless-auth`'s `disable_base64`: basic credentials are sent unencoded. */
  isBase64Disabled: boolean;
}
