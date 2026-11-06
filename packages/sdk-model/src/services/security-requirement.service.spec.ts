import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { createConfigModule, KeyPathService, type IStainlessConfig } from '@stainlex/config';
import {
  DiagnosticCollector,
  diagnosticCatalogue,
  DiagnosticSeverity,
  type IDiagnostic,
} from '@stainlex/diagnostics';
import {
  createOpenapiModule,
  type IOpenApiSecurityScheme,
  type ISpecDocument,
  NodeRemoteDocumentFetcher,
} from '@stainlex/openapi';
import { createSourcePositionsModule } from '@stainlex/source-positions';
import { afterAll, describe, expect, it } from 'vitest';

import { PrimitiveKind } from '../enums/primitive-kind.enum.js';
import type { IClientModel } from '../interfaces/i-client-model.js';
import { ClientModelService } from './client-model.service.js';
import { ConfigKeyOrderService } from './config-key-order.service.js';
import { ModelNamingService } from './model-naming.service.js';
import { SchemaDiagnosticService } from './schema-diagnostic.service.js';
import { SecurityRequirementService } from './security-requirement.service.js';
import { SecurityRoleCheckService } from './security-role-check.service.js';
import { SecuritySchemeAuthService } from './security-scheme-auth.service.js';
import { SecuritySchemeCheckService } from './security-scheme-check.service.js';
import { SecuritySchemeSourceService } from './security-scheme-source.service.js';
import { defaultCasing } from './type-reference.spec-support.js';

const fixtureDirectory = fileURLToPath(
  new URL('../../../../test/fixtures/acme/m0/', import.meta.url),
);
const { yamlSourceService } = createSourcePositionsModule();
const configModule = createConfigModule(yamlSourceService);
const openapiModule = createOpenapiModule(yamlSourceService, new NodeRemoteDocumentFetcher(null));
const keyPathService = new KeyPathService();
const configKeyOrderService = new ConfigKeyOrderService(keyPathService);
const schemaDiagnosticService = new SchemaDiagnosticService(openapiModule.specPointerService);
const securitySchemeSourceService = new SecuritySchemeSourceService(
  openapiModule.specPointerService,
  keyPathService,
  schemaDiagnosticService,
  new SecuritySchemeCheckService(openapiModule.referenceResolverService),
);
const securityRequirementService = new SecurityRequirementService(keyPathService);
const clientModelService = new ClientModelService({
  modelNamingService: new ModelNamingService(),
  keyPathService,
  securitySchemeAuthService: new SecuritySchemeAuthService(
    openapiModule.specPointerService,
    keyPathService,
    schemaDiagnosticService,
    securitySchemeSourceService,
  ),
  securitySchemeSourceService,
  securityRoleCheckService: new SecurityRoleCheckService(keyPathService),
  securityRequirementService,
  specPointerService: openapiModule.specPointerService,
});
const temporaryDirectory = mkdtempSync(join(tmpdir(), 'stainlex-security-requirement-'));

/** The schemes every case defines: an API key and an OAuth2 client-credentials scheme. */
const specSchemes: Record<string, IOpenApiSecurityScheme> = {
  ApiKeyAuth: { type: 'apiKey', name: 'X-Api-Key', in: 'header' },
  OAuth: {
    type: 'oauth2',
    flows: { clientCredentials: { tokenUrl: 'https://auth.acme.example/token', scopes: {} } },
  },
};

afterAll(() => {
  rmSync(temporaryDirectory, { recursive: true, force: true });
});

/**
 * Loads the acme M0 spec with only the cases' two security schemes.
 *
 * @returns the loaded spec.
 */
async function loadSpec(): Promise<ISpecDocument> {
  const collector = new DiagnosticCollector(diagnosticCatalogue);
  const spec = await openapiModule.specLoaderService.load(
    {
      specPaths: [join(fixtureDirectory, 'openapi.yml')],
      allowRemoteRefs: false,
      readPaths: [],
      transforms: [],
      configPositions: null,
    },
    collector,
  );
  if (spec === null) {
    throw new Error('openapi.yml did not load');
  }
  return { ...spec, document: { ...spec.document, components: { securitySchemes: specSchemes } } };
}

/**
 * Builds the client model of a config made of the given lines, with no written operation.
 *
 * @param lines - the config lines after `organization`.
 * @param findings - receives the build's diagnostics.
 * @returns the client model.
 */
async function buildClient(
  lines: readonly string[],
  findings: DiagnosticCollector,
): Promise<IClientModel> {
  const configPath = join(temporaryDirectory, 'config.yml');
  writeFileSync(configPath, ['organization: { name: acme }', ...lines, ''].join('\n'));
  const document = configModule.configLoaderService.load(configPath, findings);
  const config: IStainlessConfig | null = configModule.configValidationService.validate(
    document,
    new DiagnosticCollector(diagnosticCatalogue),
  );
  if (config === null) {
    throw new Error('the config did not validate');
  }
  return clientModelService.buildClient(
    {
      spec: await loadSpec(),
      collector: findings,
      reportedSchemaFindings: new Set(),
      configDocument: document,
      config,
      keyOrder: configKeyOrderService.index(document.positions),
      modelNamesByReference: new Map(),
      modelNamesByDuplicatePointer: new Map(),
      isVariantTitleFirst: false,
      sharedTypes: null,
      ownModelPointer: null,
      direction: null,
      casing: defaultCasing,
      reservedTypeNames: [],
      generatedTargets: ['typescript'],
      declaredModelNames: new Set<string>(),
      claimedTypeNames: new Set<string>(),
      endpointsByKey: new Map(),
      specMethodDeclarations: [],
    },
    [],
    [],
    false,
  );
}

/**
 * Lists the `ClientOpt/UnnecessarilyRequired` findings of a collector.
 *
 * @param findings - the collector a build reported to.
 * @returns the findings.
 */
function listUnnecessarilyRequired(findings: DiagnosticCollector): readonly IDiagnostic[] {
  return findings.list().filter(({ code }) => code === 'ClientOpt/UnnecessarilyRequired');
}

describe('SecurityRequirementService', () => {
  it('a required api_key under [{}, {ApiKeyAuth: []}] raises ClientOpt/UnnecessarilyRequired (Warning) at client_settings.opts.api_key', async () => {
    const findings = new DiagnosticCollector(diagnosticCatalogue);

    await buildClient(
      [
        'security: [{}, { ApiKeyAuth: [] }]',
        'client_settings:',
        '  opts:',
        '    api_key: { type: string, auth: { security_scheme: ApiKeyAuth } }',
      ],
      findings,
    );

    const [finding, ...others] = listUnnecessarilyRequired(findings);
    expect(others).toEqual([]);
    expect(finding?.severity).toBe(DiagnosticSeverity.warning);
    expect(finding?.location.config?.line).toBe(5);
    expect(finding?.message).toContain('client_settings.opts.api_key');
    expect(finding?.fix).toBe('Set nullable: true on api_key.');
  });

  it('a nullable api_key raises nothing', async () => {
    const findings = new DiagnosticCollector(diagnosticCatalogue);

    await buildClient(
      [
        'security: [{}, { ApiKeyAuth: [] }]',
        'client_settings:',
        '  opts:',
        '    api_key: { type: string, nullable: true, auth: { security_scheme: ApiKeyAuth } }',
      ],
      findings,
    );

    expect(listUnnecessarilyRequired(findings)).toEqual([]);
  });

  it('an option every alternative needs raises nothing', async () => {
    const findings = new DiagnosticCollector(diagnosticCatalogue);

    await buildClient(
      [
        'security: [{ ApiKeyAuth: [] }, { ApiKeyAuth: [], OAuth: [] }]',
        'client_settings:',
        '  opts:',
        '    api_key: { type: string, auth: { security_scheme: ApiKeyAuth } }',
      ],
      findings,
    );

    expect(listUnnecessarilyRequired(findings)).toEqual([]);
  });

  it('testCredentialOptionNames is [client_id, client_secret] for [{OAuth: []}, {ApiKeyAuth: []}] with all bound', async () => {
    const client = await buildClient(
      [
        'security: [{ OAuth: [] }, { ApiKeyAuth: [] }]',
        'client_settings:',
        '  opts:',
        '    client_id: { type: string, auth: { security_scheme: OAuth, role: client_id } }',
        '    client_secret: { type: string, auth: { security_scheme: OAuth, role: client_secret } }',
        '    api_key: { type: string, auth: { security_scheme: ApiKeyAuth } }',
      ],
      new DiagnosticCollector(diagnosticCatalogue),
    );

    expect(client.testCredentialOptionNames).toEqual(['client_id', 'client_secret']);
  });

  it('testCredentialOptionNames is [] when the only alternative is {}', async () => {
    const client = await buildClient(
      [
        'security: [{}]',
        'client_settings:',
        '  opts:',
        '    api_key: { type: string, auth: { security_scheme: ApiKeyAuth } }',
      ],
      new DiagnosticCollector(diagnosticCatalogue),
    );

    expect(client.testCredentialOptionNames).toEqual([]);
  });

  it('testCredentialOptionNames skips an alternative whose scheme no option supplies', () => {
    const names = securityRequirementService.selectTestCredentialOptions(
      [
        {
          name: 'api_key',
          type: PrimitiveKind.string,
          environmentVariable: null,
          securitySchemeName: 'ApiKeyAuth',
          credentialRole: null,
          isRequired: false,
        },
      ],
      [[{ schemeName: 'OAuth', scopes: [] }], [{ schemeName: 'ApiKeyAuth', scopes: [] }]],
    );

    expect(names).toEqual(['api_key']);
  });
});
