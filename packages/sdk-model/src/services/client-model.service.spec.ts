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
} from '@stainlex/openapi';
import { createSourcePositionsModule } from '@stainlex/source-positions';
import { afterAll, describe, expect, it } from 'vitest';

import { ParameterLocation } from '../enums/parameter-location.enum.js';
import { PrimitiveKind } from '../enums/primitive-kind.enum.js';
import { SecuritySchemeKind } from '../enums/security-scheme-kind.enum.js';
import type { IClientModel } from '../interfaces/i-client-model.js';
import { ClientModelService } from './client-model.service.js';
import { ConfigKeyOrderService } from './config-key-order.service.js';
import { ModelNamingService } from './model-naming.service.js';

const fixtureDirectory = fileURLToPath(
  new URL('../../../../test/fixtures/acme/m0/', import.meta.url),
);
const { yamlSourceService } = createSourcePositionsModule();
const configModule = createConfigModule(yamlSourceService);
const openapiModule = createOpenapiModule(yamlSourceService);
const configKeyOrderService = new ConfigKeyOrderService(new KeyPathService());
const clientModelService = new ClientModelService(
  new ModelNamingService(),
  configModule.editionService,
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
function loadSpec(): ISpecDocument {
  const collector = new DiagnosticCollector(diagnosticCatalogue);
  const spec = openapiModule.specLoaderService.load(
    join(fixtureDirectory, 'openapi.yml'),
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
function withSecuritySchemes(
  securitySchemes: Record<string, IOpenApiSecurityScheme>,
): ISpecDocument {
  const spec = loadSpec();
  return { ...spec, document: { ...spec.document, components: { securitySchemes } } };
}

/**
 * Builds the client model of a config file.
 *
 * @param configPath - the config to load; the acme M0 fixture's by default.
 * @param spec - the spec whose security schemes the options name; the acme M0 spec by default.
 * @returns the client model.
 */
function buildClient(
  configPath = join(fixtureDirectory, 'stainless.yml'),
  spec = loadSpec(),
): IClientModel {
  const collector = new DiagnosticCollector(diagnosticCatalogue);
  const document = configModule.configLoaderService.load(configPath);
  const config: IStainlessConfig | null = configModule.configValidationService.validate(
    document,
    collector,
  );
  if (config === null) {
    throw new Error('stainless.yml did not validate');
  }
  return clientModelService.buildClient(
    config,
    configKeyOrderService.index(document.positions),
    spec,
  );
}

describe('ClientModelService', () => {
  it('client is Acme, prefix ACME, option api_key reads ACME_API_KEY bound to BearerAuth, first environment production', () => {
    expect(buildClient()).toEqual({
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
          kind: SecuritySchemeKind.bearer,
          apiKeyName: null,
          apiKeyLocation: null,
        },
      ],
      environments: [{ name: 'production', baseUrl: 'https://api.acme.example' }],
      retryPolicy: { maxRetries: 2, initialDelayMs: 500, maxDelayMs: 8000 },
      timeoutMs: 60000,
    });
  });

  it('keeps environments in source order even when a name is integer-like', () => {
    const configText = [
      'organization: { name: acme-corp }',
      'environments:',
      '  sandbox: https://sandbox.acme.example',
      "  '2024': https://2024.acme.example",
      '',
    ].join('\n');
    const configPath = join(temporaryDirectory, 'integer-like.yml');
    writeFileSync(configPath, configText);

    const client = buildClient(configPath);

    expect(client.environments.map((environment) => environment.name)).toEqual(['sandbox', '2024']);
    expect(client.className).toBe('AcmeCorp');
    expect(client.environmentVariablePrefix).toBe('ACME_CORP');
    expect(client.options).toEqual([]);
  });

  it('describes an apiKey scheme with its name and location, and leaves out a scheme it cannot describe', () => {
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

    const client = buildClient(
      configPath,
      withSecuritySchemes({
        KeyAuth: { type: 'apiKey', name: 'X-Api-Key', in: 'header' },
        DigestAuth: { type: 'http', scheme: 'digest' },
      }),
    );

    expect(client.securitySchemes).toEqual([
      {
        name: 'KeyAuth',
        kind: SecuritySchemeKind.apiKey,
        apiKeyName: 'X-Api-Key',
        apiKeyLocation: ParameterLocation.header,
      },
    ]);
    expect(client.options.map((option) => option.securitySchemeName)).toEqual([
      'KeyAuth',
      'DigestAuth',
      'Missing',
      'KeyAuth',
    ]);
  });

  it.each([
    ['edition: 2026-01-30 raises Config/NotYetHonoured at error on the edition key', '', 1],
    [
      'settings.per_endpoint_security: false under 2026-01-30 raises nothing',
      'settings: { per_endpoint_security: false }\n',
      0,
    ],
  ])('per-endpoint security: %s', (_name, settingsLine, expectedCount) => {
    const configPath = join(temporaryDirectory, 'per-endpoint-security.yml');
    writeFileSync(configPath, `organization: { name: acme }\nedition: 2026-01-30\n${settingsLine}`);

    const diagnostics = reportPerEndpointSecurity(configPath);

    expect(diagnostics).toHaveLength(expectedCount);
    expect(diagnostics.slice(0, 1)).toEqual(
      expectedCount === 0
        ? []
        : [
            {
              code: 'Config/NotYetHonoured',
              severity: DiagnosticSeverity.error,
              message:
                'Per-endpoint security, which edition 2026-01-30 switches on, is not honoured yet (F11, phase 1).',
              location: {
                spec: null,
                config: { file: configPath, line: 2, column: 1, keyPath: 'edition' },
              },
              target: null,
              fix: 'Set settings.per_endpoint_security: false to keep sending every credential on every request.',
            },
          ],
    );
  });

  it('per-endpoint security turned on with settings.per_endpoint_security: true is reported at that key', () => {
    const configPath = join(temporaryDirectory, 'per-endpoint-security-true.yml');
    writeFileSync(
      configPath,
      'organization: { name: acme }\nedition: 2026-01-30\nsettings: { per_endpoint_security: true }\n',
    );

    expect(
      reportPerEndpointSecurity(configPath).map(
        (diagnostic) => diagnostic.location.config?.keyPath,
      ),
    ).toEqual(['settings.per_endpoint_security']);
  });

  it('the oldest edition reports nothing about per-endpoint security', () => {
    expect(reportPerEndpointSecurity(join(fixtureDirectory, 'stainless.yml'))).toEqual([]);
  });
});

/**
 * Reports per-endpoint security for one config file.
 *
 * @param configPath - the config to load.
 * @returns the diagnostics the report raised.
 */
function reportPerEndpointSecurity(configPath: string): readonly IDiagnostic[] {
  const collector = new DiagnosticCollector(diagnosticCatalogue);
  const document = configModule.configLoaderService.load(configPath);
  const config = configModule.configValidationService.validate(document, collector);
  if (config === null) {
    throw new Error(`${configPath} did not validate`);
  }
  const editions = configModule.editionService.resolve(config, collector, document.positions);
  const findings = new DiagnosticCollector(diagnosticCatalogue);
  clientModelService.reportPerEndpointSecurity(config, document, editions, findings);
  return findings.list();
}
