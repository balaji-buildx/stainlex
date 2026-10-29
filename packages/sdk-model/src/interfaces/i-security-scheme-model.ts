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
  /** How the credential is attached. */
  kind: SecuritySchemeKind;
  /** For an `apiKey` scheme, the header, query parameter or cookie name; otherwise `null`. */
  apiKeyName: string | null;
  /** For an `apiKey` scheme, where the key is sent; otherwise `null`. */
  apiKeyLocation: ParameterLocation | null;
}
