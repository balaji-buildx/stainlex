import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { createConfigModule } from '@stainlex/config';
import { DiagnosticCollector, diagnosticCatalogue, type IDiagnostic } from '@stainlex/diagnostics';
import { createOpenapiModule } from '@stainlex/openapi';
import { createSourcePositionsModule } from '@stainlex/source-positions';
import { afterAll, describe, expect, it } from 'vitest';

import type { ISdkModel } from '../interfaces/i-sdk-model.js';
import { createSdkModelModule } from '../sdk-model.module.js';

const fixtureDirectory = fileURLToPath(
  new URL('../../../../test/fixtures/acme/m0/', import.meta.url),
);
const temporaryDirectory = mkdtempSync(join(tmpdir(), 'stainlex-resource-mapping-'));
const { yamlSourceService } = createSourcePositionsModule();
const configModule = createConfigModule(yamlSourceService);
const openapiModule = createOpenapiModule(yamlSourceService);
const { sdkModelBuilderService } = createSdkModelModule(configModule, openapiModule);
const fixtureConfigText = readFileSync(join(fixtureDirectory, 'stainless.yml'), 'utf8');

interface IBuildOutcome {
  model: ISdkModel;
  diagnostics: readonly IDiagnostic[];
  configPath: string;
}

afterAll(() => {
  rmSync(temporaryDirectory, { recursive: true, force: true });
});

/**
 * Builds the acme M0 spec against the fixture config with its methods block replaced.
 *
 * @param fileName - the temporary config's file name.
 * @param methodLines - the `methods:` entries, already indented for the `accounts` resource.
 * @returns the model, the build's diagnostics and the temporary config's path.
 */
function buildWithMethods(fileName: string, methodLines: string): IBuildOutcome {
  const configPath = join(temporaryDirectory, fileName);
  const methodsBlock = /( {4}methods:\n)(?: {6}.*\n)+/;
  writeFileSync(configPath, fixtureConfigText.replace(methodsBlock, `$1${methodLines}`));
  const collector = new DiagnosticCollector(diagnosticCatalogue);
  const configDocument = configModule.configLoaderService.load(configPath);
  const config = configModule.configValidationService.validate(configDocument, collector);
  const spec = openapiModule.specLoaderService.load(
    join(fixtureDirectory, 'openapi.yml'),
    collector,
  );
  if (config === null || spec === null) {
    throw new Error(`${fileName} did not load`);
  }
  const editions = configModule.editionService.resolve(config, collector, configDocument.positions);
  const model = sdkModelBuilderService.build({ spec, configDocument, config, editions }, collector);
  return { model, diagnostics: collector.list(), configPath };
}

describe('ResourceMappingService', () => {
  it('a config method on get /nope raises Endpoint/NotFound', () => {
    const { model, diagnostics, configPath } = buildWithMethods(
      'nope.yml',
      '      retrieve: get /accounts/{account_id}\n      nope: get /nope\n',
    );

    const notFound = diagnostics.find((diagnostic) => diagnostic.code === 'Endpoint/NotFound');
    expect(notFound).toEqual({
      code: 'Endpoint/NotFound',
      severity: 'error',
      message: 'get /nope is not an endpoint in the spec.',
      location: {
        spec: null,
        config: {
          file: configPath,
          line: 12,
          column: 7,
          keyPath: 'resources.accounts.methods.nope',
        },
      },
      target: null,
      fix: null,
    });
    expect(model.resources[0]?.methods.map((method) => method.name)).toEqual(['retrieve']);
    expect(model.configuredEndpointCount).toBe(1);
  });

  it('a shorthand that is not "<verb> <path>" raises Endpoint/NotFound naming the expected form', () => {
    const { diagnostics } = buildWithMethods(
      'malformed.yml',
      '      retrieve: GET /accounts/{account_id}\n',
    );

    expect(
      diagnostics
        .filter((diagnostic) => diagnostic.code === 'Endpoint/NotFound')
        .map((diagnostic) => diagnostic.message),
    ).toEqual([
      "GET /accounts/{account_id} is not an endpoint: a method is written '<verb> <path>', with a lowercase verb and a path beginning '/'.",
    ]);
  });

  it('keeps methods in config source order, never alphabetical', () => {
    const { model } = buildWithMethods(
      'order.yml',
      '      create: post /accounts\n      retrieve: get /accounts/{account_id}\n',
    );

    expect(model.resources[0]?.methods.map((method) => method.name)).toEqual([
      'create',
      'retrieve',
    ]);
  });

  it('skips an object-form method without failing, leaving its endpoint not configured', () => {
    const { model, diagnostics } = buildWithMethods(
      'object-form.yml',
      "      retrieve: { endpoint: 'get /accounts/{account_id}' }\n      create: post /accounts\n",
    );

    expect(model.resources[0]?.methods.map((method) => method.name)).toEqual(['create']);
    expect(diagnostics.map((diagnostic) => diagnostic.code)).toEqual([
      'Endpoint/NotConfigured',
      'Endpoint/NotConfigured',
    ]);
  });
});
