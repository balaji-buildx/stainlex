import type { CredentialRole, IClientOptionModel, ISecuritySchemeModel } from '@stainlex/sdk-model';

/**
 * A security scheme of the client with the client options that supply its credentials, as the Python
 * client's auth members are written from it (F11).
 */
export interface IClientAuthScheme {
  /** The scheme. */
  scheme: ISecuritySchemeModel;
  /** The options bound to the scheme, by the part of the credential each supplies. */
  optionsByRole: ReadonlyMap<CredentialRole, IClientOptionModel>;
  /** The scheme's helper property, such as `_bearer_auth` (`A _client.py:161,168@40155da`). */
  helperName: string;
}
