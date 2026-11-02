import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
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

import { ParameterLocation } from '../enums/parameter-location.enum.js';
import { PrimitiveKind } from '../enums/primitive-kind.enum.js';
import { SecuritySchemeKind } from '../enums/security-scheme-kind.enum.js';
import type { IClientModel } from '../interfaces/i-client-model.js';
import { ClientModelService } from './client-model.service.js';
import { ConfigKeyOrderService } from './config-key-order.service.js';
import { MethodExtensionService } from './method-extension.service.js';
import { ModelNamingService } from './model-naming.service.js';
import { SchemaDiagnosticService } from './schema-diagnostic.service.js';
import { SpecBindingService } from './spec-binding.service.js';
import { TargetAttributeService } from './target-attribute.service.js';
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
const clientModelService = new ClientModelService(
  new ModelNamingService(),
  keyPathService,
  new SpecBindingService(
    openapiModule.specPointerService,
    keyPathService,
    new MethodExtensionService(
      schemaDiagnosticService,
      configModule.keyOwnershipRegistryService,
      new TargetAttributeService(),
    ),
    schemaDiagnosticService,
  ),
  openapiModule.specPointerService,
);
const temporaryDirectory = mkdtempSync(join(tmpdir(), 'stainlex-client-model-'));

afterAll(() => {
  rmSync(temporaryDirectory, { recursive: true, force: true });
});

/**
 * Loads the acme M0 spec.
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
  return spec;
}

/**
 * Replaces the acme M0 spec's security schemes.
 *
 * @param securitySchemes - the schemes, by name.
 * @returns the spec with only those schemes.
 */
async function withSecuritySchemes(
  securitySchemes: Record<string, IOpenApiSecurityScheme>,
): Promise<ISpecDocument> {
  const spec = await loadSpec();
  return { ...spec, document: { ...spec.document, components: { securitySchemes } } };
}

/**
 * Builds the client model of a config file, collecting what the build reports.
 *
 * @param configPath - the config to load; the acme M0 fixture's by default.
 * @param spec - the spec whose security schemes the options name; the acme M0 spec by default.
 * @param findings - receives the build's diagnostics; a fresh collector by default.
 * @returns the client model.
 */
async function buildClient(
  configPath = join(fixtureDirectory, 'stainless.yml'),
  spec: ISpecDocument | null = null,
  findings = new DiagnosticCollector(diagnosticCatalogue),
): Promise<IClientModel> {
  const document = configModule.configLoaderService.load(configPath, findings);
  const config: IStainlessConfig | null = configModule.configValidationService.validate(
    document,
    new DiagnosticCollector(diagnosticCatalogue),
  );
  if (config === null) {
    throw new Error('stainless.yml did not validate');
  }
  return clientModelService.buildClient(
    {
      spec: spec ?? (await loadSpec()),
      collector: findings,
      reportedSchemaFindings: new Set(),
      configDocument: document,
      config,
      keyOrder: configKeyOrderService.index(document.positions),
      modelNamesByReference: new Map(),
      isVariantTitleFirst: false,
      sharedTypes: null,
      modelNamesByShape: new Map<string, string>(),
      ownModelPointer: null,
      casing: defaultCasing,
      declaredModelNames: new Set<string>(),
      claimedTypeNames: new Set<string>(),
      endpointsByKey: new Map(),
      specMethodDeclarations: [],
    },
    [],
  );
}

/**
 * Builds the acme M0 client with its config rewritten, and returns what the build reported.
 *
 * @param edit - turns the fixture's config text into the variant's.
 * @returns the diagnostics.
 */
async function reportClientFindings(
  edit: (text: string) => string,
): Promise<readonly IDiagnostic[]> {
  const configPath = join(temporaryDirectory, 'edited.yml');
  writeFileSync(configPath, edit(readFileSync(join(fixtureDirectory, 'stainless.yml'), 'utf8')));
  const findings = new DiagnosticCollector(diagnosticCatalogue);
  await buildClient(configPath, await loadSpec(), findings);
  return findings.list();
}

describe('ClientModelService', () => {
  it('client is Acme, prefix ACME, option api_key reads ACME_API_KEY bound to BearerAuth, first environment production', async () => {
    expect(await buildClient()).toEqual({
      className: 'Acme',
      environmentVariablePrefix: 'ACME',
      options: [
        {
          name: 'api_key',
          type: PrimitiveKind.string,
          environmentVariable: 'ACME_API_KEY',
          securitySchemeName: 'BearerAuth',
          isRequired: true,
        },
      ],
      securitySchemes: [
        {
          name: 'BearerAuth',
          specPointer: '/components/securitySchemes/BearerAuth',
          kind: SecuritySchemeKind.bearer,
          apiKeyName: null,
          apiKeyLocation: null,
          authKeyword: null,
          isBase64Disabled: false,
        },
      ],
      environments: [{ name: 'production', baseUrl: 'https://api.acme.example' }],
      retryPolicy: { maxRetries: 2, initialDelayMs: 500, maxDelayMs: 8000 },
      timeoutMs: 60000,
      methods: [],
    });
  });

  it('keeps environments in source order even when a name is integer-like', async () => {
    const configText = [
      'organization: { name: acme-corp }',
      'environments:',
      '  sandbox: https://sandbox.acme.example',
      "  '2024': https://2024.acme.example",
      '',
    ].join('\n');
    const configPath = join(temporaryDirectory, 'integer-like.yml');
    writeFileSync(configPath, configText);

    const client = await buildClient(configPath);

    expect(client.environments.map((environment) => environment.name)).toEqual(['sandbox', '2024']);
    expect(client.className).toBe('AcmeCorp');
    expect(client.environmentVariablePrefix).toBe('ACME_CORP');
    expect(client.options).toEqual([]);
  });

  it('describes an apiKey scheme with its name and location, and leaves out a scheme it cannot describe', async () => {
    const configText = [
      'organization: { name: acme }',
      'client_settings:',
      '  opts:',
      '    api_key: { type: string, auth: { security_scheme: KeyAuth } }',
      '    token: { type: string, auth: { security_scheme: DigestAuth } }',
      '    secret: { type: string, auth: { security_scheme: Missing } }',
      '    other_key: { type: string, auth: { security_scheme: KeyAuth } }',
      '',
    ].join('\n');
    const configPath = join(temporaryDirectory, 'schemes.yml');
    writeFileSync(configPath, configText);

    const client = await buildClient(
      configPath,
      await withSecuritySchemes({
        KeyAuth: { type: 'apiKey', name: 'X-Api-Key', in: 'header' },
        DigestAuth: { type: 'http', scheme: 'digest' },
      }),
    );

    expect(client.securitySchemes).toEqual([
      {
        name: 'KeyAuth',
        specPointer: '/components/securitySchemes/KeyAuth',
        kind: SecuritySchemeKind.apiKey,
        apiKeyName: 'X-Api-Key',
        apiKeyLocation: ParameterLocation.header,
        authKeyword: null,
        isBase64Disabled: false,
      },
    ]);
    expect(client.options.map((option) => option.securitySchemeName)).toEqual([
      'KeyAuth',
      'DigestAuth',
      'Missing',
      'KeyAuth',
    ]);
  });

  it('raises Security/SchemeNotFound at the key when auth.security_scheme names an undefined scheme', async () => {
    const diagnostics = await reportClientFindings((text) =>
      text.replace('BearerAuth', 'BearerAuht'),
    );

    expect(diagnostics).toEqual([
      {
        code: 'Security/SchemeNotFound',
        severity: DiagnosticSeverity.error,
        message:
          "client_settings.opts.api_key.auth.security_scheme names the security scheme BearerAuht, which the spec's components.securitySchemes does not define.",
        location: {
          spec: null,
          config: {
            file: join(temporaryDirectory, 'edited.yml'),
            line: 6,
            column: 62,
            keyPath: 'client_settings.opts.api_key.auth.security_scheme',
          },
        },
        target: null,
        fix: 'Name one of the schemes the spec defines: BearerAuth.',
      },
    ]);
  });

  it('raises nothing when every named scheme is defined', async () => {
    expect(await reportClientFindings((text) => text)).toEqual([]);
  });
});
