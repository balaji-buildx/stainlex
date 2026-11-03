import type { IClientOptionAuthConfig } from '@stainlex/config';

import { CredentialRole } from '../enums/credential-role.enum.js';
import { SecuritySchemeKind } from '../enums/security-scheme-kind.enum.js';

/** The `auth.role` values the config accepts. */
type ConfigRole = NonNullable<IClientOptionAuthConfig['role']>;

/** The role each `auth.role` value names. */
export const credentialRoleByConfigRole: Readonly<Record<ConfigRole, CredentialRole>> = {
  value: CredentialRole.value,
  username: CredentialRole.username,
  password: CredentialRole.password,
  client_id: CredentialRole.clientId,
  client_secret: CredentialRole.clientSecret,
};

/** The `auth.role` spelling of each role, for messages that quote the config. */
export const configRoleByCredentialRole: Readonly<Record<CredentialRole, ConfigRole>> = {
  [CredentialRole.value]: 'value',
  [CredentialRole.username]: 'username',
  [CredentialRole.password]: 'password',
  [CredentialRole.clientId]: 'client_id',
  [CredentialRole.clientSecret]: 'client_secret',
};

/**
 * The roles each kind of scheme needs, each supplied by exactly one option (F11 "Linking options to
 * schemes"): a token or key is one value, basic and digest credentials are a user name and a
 * password, and OAuth2 client credentials are a client id and a secret.
 */
export const credentialRolesBySchemeKind: Readonly<
  Record<SecuritySchemeKind, readonly CredentialRole[]>
> = {
  [SecuritySchemeKind.bearer]: [CredentialRole.value],
  [SecuritySchemeKind.apiKey]: [CredentialRole.value],
  [SecuritySchemeKind.basic]: [CredentialRole.username, CredentialRole.password],
  [SecuritySchemeKind.digest]: [CredentialRole.username, CredentialRole.password],
  [SecuritySchemeKind.oauth2]: [CredentialRole.clientId, CredentialRole.clientSecret],
};
