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
 * The roles each kind of scheme takes (F11 "Linking options to schemes"): a token or key is one
 * value, basic credentials are a user name and a password, and OAuth2 client credentials are a
 * client id and a secret. A digest scheme has no entry: no target writes it, so it takes no role.
 */
export const credentialRolesBySchemeKind: Readonly<
  Partial<Record<SecuritySchemeKind, readonly CredentialRole[]>>
> = {
  [SecuritySchemeKind.bearer]: [CredentialRole.value],
  [SecuritySchemeKind.apiKey]: [CredentialRole.value],
  [SecuritySchemeKind.basic]: [CredentialRole.username, CredentialRole.password],
  [SecuritySchemeKind.oauth2]: [CredentialRole.clientId, CredentialRole.clientSecret],
};

/**
 * The kinds whose every role must be supplied by exactly one option: F11 states it for basic
 * ("exactly one `username` and one `password`") and OAuth2 ("exactly one `client_id` and one
 * `client_secret`"), and for no other kind.
 */
export const exactlyOnceSchemeKinds: readonly SecuritySchemeKind[] = [
  SecuritySchemeKind.basic,
  SecuritySchemeKind.oauth2,
];
