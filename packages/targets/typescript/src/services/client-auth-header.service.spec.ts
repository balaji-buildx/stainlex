import {
  type ICasingModel,
  type IClientModel,
  type IClientOptionModel,
  type ISdkModel,
  type ISecuritySchemeModel,
  ArrayFormat,
  CredentialRole,
  ParameterLocation,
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

const queryKeyScheme: ISecuritySchemeModel = {
  ...bearerScheme,
  name: 'ApiKeyAuth',
  specPointer: '#/components/securitySchemes/ApiKeyAuth',
  kind: SecuritySchemeKind.apiKey,
  apiKeyName: 'api_key',
  apiKeyLocation: ParameterLocation.query,
};

const nullableKeyOption: IClientOptionModel = {
  ...tokenOption,
  name: 'api_key',
  environmentVariable: 'ACME_API_KEY',
  securitySchemeName: 'ApiKeyAuth',
  isRequired: false,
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
    requiresWebSocketDependencies: false,
    idempotencyHeader: null,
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
    multipartSettings: { arrayFormat: ArrayFormat.brackets },
    streamingHandlers: [],
  };
}

describe('ClientAuthHeaderService', () => {
  const service = new ClientAuthHeaderService(
    new TypeScriptNamingService(new ModelNamingService()),
    new SourceFileRendererService(),
  );

  it('fills authMembers with validateHeaders, authHeaders and a protected async helper per scheme', () => {
    const [fill, queryFill, fieldsFill, replayFill, ...others] = service.listSlotFills(
      buildModel([bearerScheme], [tokenOption]),
    );

    expect(others).toEqual([]);
    expect(queryFill).toEqual({ slot: ClientBaseSlot.authQuery, code: '' });
    expect(fieldsFill).toEqual({ slot: ClientBaseSlot.authFields, code: '' });
    expect(replayFill).toEqual({ slot: ClientBaseSlot.authReplay, code: '' });
    expect(fill?.slot).toBe(ClientBaseSlot.authMembers);
    expect(fill?.code).toContain('protected validateHeaders(_headers: NullableHeaders): void {');
    expect(fill?.code).toContain(
      'protected async authHeaders(opts: FinalRequestOptions): Promise<NullableHeaders | undefined> {\nreturn buildHeaders([await this.bearerAuth(opts)]);\n}',
    );
    expect(fill?.code).toContain(
      `protected async bearerAuth(opts: FinalRequestOptions): Promise<NullableHeaders | undefined> {\nreturn buildHeaders([{ Authorization: \`Bearer \${this.token}\` }]);\n}`,
    );
  });

  it('fills authQuery with the merge, and writes authQuery, when a scheme sends its key in the query', () => {
    const [fill, queryFill] = service.listSlotFills(
      buildModel([queryKeyScheme], [{ ...nullableKeyOption, isRequired: true }]),
    );

    expect(queryFill).toEqual({
      slot: ClientBaseSlot.authQuery,
      code: '(await this.authQuery(options).then((authQuery) => authQuery && { ...authQuery, ...this.defaultQuery(), ...options.query })) ??',
    });
    expect(fill?.code).toContain(
      'protected async authQuery(opts: FinalRequestOptions): Promise<Record<string, string> | undefined> {\nreturn { api_key: this.apiKey };\n}',
    );
    expect(fill?.code).toContain('return buildHeaders([]);');
  });

  it('renders #selectHelpers under per-endpoint security, and sends every member through it', () => {
    const client = {
      ...buildModel([bearerScheme, queryKeyScheme], [tokenOption, nullableKeyOption]).client,
      isPerEndpointSecurity: true,
    };

    const members = service.renderAuthMembers(client, casing);

    expect(members).toContain(
      "const helpers = this.#selectHelpers(opts);\nreturn buildHeaders([helpers.includes('bearerAuth') ? await this.bearerAuth(opts) : undefined]);",
    );
    expect(members).toContain(
      "return { ...(helpers.includes('apiKeyAuth') && this.apiKey !== null ? { api_key: this.apiKey } : {}) };",
    );
    expect(members).toContain(
      "bearerAuth: { helper: 'bearerAuth', options: { token: true } },\napiKeyAuth: { helper: 'apiKeyAuth', options: { apiKey: this.apiKey !== null } },",
    );
    expect(members).toContain(
      `throw new Errors.AcmeError(\`No credentials for this request: set \${choices.join(', or ')}.\`);\n}`,
    );
  });

  it('keeps the M1b members without per-endpoint security: no #selectHelpers', () => {
    const members = service.renderAuthMembers(
      buildModel([bearerScheme], [tokenOption]).client,
      casing,
    );

    expect(members).not.toContain('#selectHelpers');
    expect(members).not.toContain('authQuery');
  });
});
