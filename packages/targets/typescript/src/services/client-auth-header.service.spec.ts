import {
  type ICasingModel,
  type IClientModel,
  type IClientOptionModel,
  type ISdkModel,
  type ISecuritySchemeModel,
  ArrayFormat,
  CredentialRole,
  defaultInitialisms,
  ModelNamingService,
  NestedFormat,
  PrimitiveKind,
  SecuritySchemeKind,
} from '@stainlex/sdk-model';
import { describe, expect, it } from 'vitest';

import { ClientBaseSlot } from '../enums/client-base-slot.enum.js';
import { ClientAuthHeaderService } from './client-auth-header.service.js';
import { SourceFileRendererService } from './source-file-renderer.service.js';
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
  description: null,
  example: null,
  defaultValue: null,
  serverVariable: null,
  transport: null,
};

/** Builds an SDK model whose client has the schemes and options given, and nothing else. */
function buildModel(
  securitySchemes: readonly ISecuritySchemeModel[],
  options: readonly IClientOptionModel[],
): ISdkModel {
  const client: IClientModel = {
    className: 'Acme',
    environmentVariablePrefix: 'ACME',
    options,
    securitySchemes,
    testCredentialOptionNames: [],
    defaultHeaders: [],
    environments: [],
    retryPolicy: { maxRetries: 2, initialDelayMs: 500, maxDelayMs: 8000 },
    isPerEndpointSecurity: false,
    timeoutMs: 60000,
    methods: [],
  };
  return {
    client,
    resources: [],
    models: [],
    casing,
    packageConstants: [],
    configuredEndpointCount: 0,
    specHash: '',
    configHash: '',
    targetPackages: [],
    docsUrl: null,
    readmeExamples: [],
    paginationSchemes: [],
    querySettings: { arrayFormat: ArrayFormat.comma, nestedFormat: NestedFormat.brackets },
  };
}

describe('ClientAuthHeaderService', () => {
  const service = new ClientAuthHeaderService(
    new TypeScriptNamingService(new ModelNamingService()),
    new SourceFileRendererService(),
  );

  it('fills authMembers with validateHeaders, authHeaders and a protected async helper per scheme', () => {
    const [fill, queryFill, ...others] = service.listSlotFills(
      buildModel([bearerScheme], [tokenOption]),
    );

    expect(others).toEqual([]);
    expect(queryFill).toEqual({ slot: ClientBaseSlot.authQuery, code: '' });
    expect(fill?.slot).toBe(ClientBaseSlot.authMembers);
    expect(fill?.code).toContain('protected validateHeaders(_headers: NullableHeaders): void {');
    expect(fill?.code).toContain(
      'protected async authHeaders(opts: FinalRequestOptions): Promise<NullableHeaders | undefined> {\nreturn buildHeaders([await this.bearerAuth(opts)]);\n}',
    );
    expect(fill?.code).toContain(
      `protected async bearerAuth(opts: FinalRequestOptions): Promise<NullableHeaders | undefined> {\nreturn buildHeaders([{ Authorization: \`Bearer \${this.token}\` }]);\n}`,
    );
  });
});
