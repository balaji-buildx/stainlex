import { type ISecuritySchemeModel, SecuritySchemeKind } from '@stainlex/sdk-model';

import type { IClientCredentialsSchemeModel } from '../interfaces/i-client-credentials-scheme-model.js';

/**
 * Whether a security scheme is OAuth2 with a client-credentials token URL, whose SDK fetches its own
 * tokens (F11 contract 6, protocol task 45). It is the one gate for everything such a scheme ships:
 * `internal/oauth.ts`, the `ClientCredentialsTokenManager` import, the token fields, the 401 replay,
 * the reserved `replayWithFreshToken` and the client id and secret roles (task 45 review minor 2).
 *
 * @param scheme - the scheme.
 * @returns the narrowing, with its `tokenUrl` known to be set.
 */
export const isClientCredentialsScheme = (
  scheme: ISecuritySchemeModel,
): scheme is IClientCredentialsSchemeModel =>
  scheme.kind === SecuritySchemeKind.oauth2 && scheme.tokenUrl !== null;
