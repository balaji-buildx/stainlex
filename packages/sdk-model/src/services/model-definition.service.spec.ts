import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { createConfigModule, KeyPathService } from '@stainlex/config';
import { DiagnosticCollector, diagnosticCatalogue, type IDiagnostic } from '@stainlex/diagnostics';
import { createOpenapiModule } from '@stainlex/openapi';
import { createSourcePositionsModule } from '@stainlex/source-positions';
import { afterAll, describe, expect, it } from 'vitest';

import type { IDeclaredModel } from '../interfaces/i-declared-model.js';
import { ConfigKeyOrderService } from './config-key-order.service.js';
import { ModelDefinitionService } from './model-definition.service.js';
import { ModelNamingService } from './model-naming.service.js';
import { TypeReferenceService } from './type-reference.service.js';

const fixtureDirectory = fileURLToPath(
  new URL('../../../../test/fixtures/acme/m0/', import.meta.url),
);
const { yamlSourceService } = createSourcePositionsModule();
const configModule = createConfigModule(yamlSourceService);
const openapiModule = createOpenapiModule(yamlSourceService);
const configKeyOrderService = new ConfigKeyOrderService(new KeyPathService());
const modelDefinitionService = new ModelDefinitionService(
  openapiModule.referenceResolverService,
  new ModelNamingService(),
  new TypeReferenceService(openapiModule.referenceResolverService),
);
const temporaryDirectory = mkdtempSync(join(tmpdir(), 'stainlex-model-definition-'));

interface IResolveOutcome {
  declaredModels: readonly IDeclaredModel[];
  diagnostics: readonly IDiagnostic[];
}

afterAll(() => {
  rmSync(temporaryDirectory, { recursive: true, force: true });
});

/**
 * Resolves the declared models of a config written against the acme M0 spec.
 *
 * @param modelLines - the `models:` entries of an `accounts` resource, already indented.
 * @returns the declared models and every diagnostic raised.
 */
function resolveModels(modelLines: string): IResolveOutcome {
  const configPath = join(temporaryDirectory, 'stainless.yml');
  writeFileSync(
    configPath,
    `organization: { name: acme }\nresources:\n  accounts:\n    models:\n${modelLines}`,
  );
  const collector = new DiagnosticCollector(diagnosticCatalogue);
  const document = configModule.configLoaderService.load(configPath);
  const config = configModule.configValidationService.validate(document, collector);
  const spec = openapiModule.specLoaderService.load(
    join(fixtureDirectory, 'openapi.yml'),
    collector,
  );
  if (config === null || spec === null) {
    throw new Error('the inputs did not load');
  }
  const declaredModels = modelDefinitionService.resolveDeclaredModels(
    config,
    configKeyOrderService.index(document.positions),
    spec,
    collector,
  );
  return { declaredModels, diagnostics: collector.list() };
}

describe('ModelDefinitionService', () => {
  it('reads a bare name and a full reference alike, naming each model in PascalCase', () => {
    const { declaredModels, diagnostics } = resolveModels(
      "      account: Account\n      primary_account: '#/components/schemas/Account'\n",
    );

    expect(diagnostics).toEqual([]);
    expect(declaredModels.map((model) => [model.name, model.reference])).toEqual([
      ['Account', '#/components/schemas/Account'],
      ['PrimaryAccount', '#/components/schemas/Account'],
    ]);
  });

  it('reports a model whose schema is missing as OAS/ReferenceNotFound and leaves it out', () => {
    const { declaredModels, diagnostics } = resolveModels('      ghost: Ghost\n');

    expect(declaredModels).toEqual([]);
    expect(diagnostics.map((diagnostic) => [diagnostic.code, diagnostic.message])).toEqual([
      [
        'OAS/ReferenceNotFound',
        "The reference '#/components/schemas/Ghost' points at nothing in this spec.",
      ],
    ]);
  });

  it('skips an object-form model, whose keys the report already flags', () => {
    const { declaredModels, diagnostics } = resolveModels(
      "      account: { openapi_uri: '#/components/schemas/Account' }\n",
    );

    expect(declaredModels).toEqual([]);
    expect(diagnostics).toEqual([]);
  });
});
