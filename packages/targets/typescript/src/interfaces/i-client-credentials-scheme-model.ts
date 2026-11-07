import type { ISecuritySchemeModel } from '@stainlex/sdk-model';

/**
 * A security scheme known to be OAuth2 with a client-credentials token URL, as
 * `isClientCredentialsScheme` narrows it (F11 contract 6, protocol task 45).
 */
export interface IClientCredentialsSchemeModel extends ISecuritySchemeModel {
  /** The token endpoint, as the spec writes it: never `null` here. */
  tokenUrl: string;
}
