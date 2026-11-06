import {
  type ICasingModel,
  type IClientModel,
  type IClientOptionModel,
  type ISecuritySchemeModel,
  CredentialRole,
  defaultInitialisms,
  ModelNamingService,
  PrimitiveKind,
  SecuritySchemeKind,
} from '@stainlex/sdk-model';
import { describe, expect, it } from 'vitest';

import { ClientAuthHeaderService } from './client-auth-header.service.js';
import { TypeScriptNamingService } from './typescript-naming.service.js';

/** The casing of a config with no `custom_casings`. */
const casing: ICasingModel = { initialisms: defaultInitialisms, overrides: [] };

const bearerScheme: ISecuritySchemeModel = {
  name: 'bearerAuth',
  specPointer: '#/components/securitySchemes/bearerAuth',
  kind: SecuritySchemeKind.bearer,
  apiKeyName: null,
  apiKeyLocation: null,
  authKeyword: null,
  isBase64Disabled: false,
  tokenUrl: null,
};

const tokenOption: IClientOptionModel = {
  name: 'token',
  type: PrimitiveKind.string,
  environmentVariable: 'ACME_TOKEN',
  securitySchemeName: 'bearerAuth',
  credentialRole: CredentialRole.value,
  isRequired: true,
};

/** Builds a client model that has only the parts the auth writer reads. */
function buildClient(
  securitySchemes: readonly ISecuritySchemeModel[],
  options: readonly IClientOptionModel[],
): IClientModel {
  return {
    className: 'Acme',
    environmentVariablePrefix: 'ACME',
    options,
    securitySchemes,
    testCredentialOptionNames: [],
    environments: [],
    retryPolicy: { maxRetries: 2, initialDelayMs: 500, maxDelayMs: 8000 },
    isPerEndpointSecurity: false,
    timeoutMs: 60000,
    methods: [],
  };
}

describe('ClientAuthHeaderService', () => {
  const service = new ClientAuthHeaderService(
    new TypeScriptNamingService(new ModelNamingService()),
  );

  it('writes a bearer header with the token option', () => {
    const member = service.buildAuthHeadersMember(
      buildClient([bearerScheme], [tokenOption]),
      casing,
    );

    expect(member).toEqual({
      docComment: null,
      code: `protected authHeaders(): HeadersLike {\nreturn { Authorization: \`Bearer \${this.token}\` };\n}`,
    });
  });
});
