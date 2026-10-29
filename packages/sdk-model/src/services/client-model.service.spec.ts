import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { createConfigModule, KeyPathService, type IStainlessConfig } from '@stainlex/config';
import { DiagnosticCollector, diagnosticCatalogue } from '@stainlex/diagnostics';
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
const clientModelService = new ClientModelService(new ModelNamingService());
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
});
