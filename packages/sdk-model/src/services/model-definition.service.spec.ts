import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { createConfigModule, KeyPathService } from '@stainlex/config';
import { DiagnosticCollector, diagnosticCatalogue, type IDiagnostic } from '@stainlex/diagnostics';
import { createOpenapiModule } from '@stainlex/openapi';
import { createSourcePositionsModule } from '@stainlex/source-positions';
import { afterAll, describe, expect, it } from 'vitest';

import { PrimitiveKind } from '../enums/primitive-kind.enum.js';
import { TypeReferenceKind } from '../enums/type-reference-kind.enum.js';
import type { IDeclaredModel } from '../interfaces/i-declared-model.js';
import type { IModelDefinition } from '../interfaces/i-model-definition.js';
import { ConfigKeyOrderService } from './config-key-order.service.js';
import { ModelDefinitionService } from './model-definition.service.js';
import { ModelNamingService } from './model-naming.service.js';
import { createTypeReferenceService } from './type-reference.spec-support.js';

const acmeSpecPath = fileURLToPath(
  new URL('../../../../test/fixtures/acme/m0/openapi.yml', import.meta.url),
);
const referenceChainSpecPath = fileURLToPath(
  new URL('../../../../test/fixtures/sdk-model/reference-chain.yaml', import.meta.url),
);
const { yamlSourceService } = createSourcePositionsModule();
const configModule = createConfigModule(yamlSourceService);
const openapiModule = createOpenapiModule(yamlSourceService);
const configKeyOrderService = new ConfigKeyOrderService(new KeyPathService());
const modelDefinitionService = new ModelDefinitionService(
  openapiModule.specPointerService,
  new ModelNamingService(),
  createTypeReferenceService(openapiModule),
);
const temporaryDirectory = mkdtempSync(join(tmpdir(), 'stainlex-model-definition-'));

interface IResolveOutcome {
  declaredModels: readonly IDeclaredModel[];
  definitions: readonly IModelDefinition[];
  diagnostics: readonly IDiagnostic[];
}

afterAll(() => {
  rmSync(temporaryDirectory, { recursive: true, force: true });
});

/**
 * Resolves and defines the declared models of a config written against a spec.
 *
 * @param modelLines - the `models:` entries of an `accounts` resource, already indented.
 * @param specPath - the spec to resolve against; the acme M0 spec by default.
 * @param otherResourceLines - further resources after `accounts`, already indented.
 * @returns the declared models, their definitions and every diagnostic raised.
 */
async function resolveModels(
  modelLines: string,
  specPath = acmeSpecPath,
  otherResourceLines = '',
): Promise<IResolveOutcome> {
  const configPath = join(temporaryDirectory, 'stainless.yml');
  writeFileSync(
    configPath,
    `organization: { name: acme }\nenvironments: {}\nreadme: {}\nresources:\n  accounts:\n    models:\n${modelLines}${otherResourceLines}`,
  );
  const collector = new DiagnosticCollector(diagnosticCatalogue);
  const document = configModule.configLoaderService.load(configPath, collector);
  const config = configModule.configValidationService.validate(document, collector);
  const spec = await openapiModule.specLoaderService.load(
    { specPaths: [specPath], allowRemoteRefs: false, transforms: [], configPositions: null },
    collector,
  );
  if (config === null || spec === null) {
    throw new Error('the inputs did not load');
  }
  const context = {
    spec,
    collector,
    reportedSchemaFindings: new Set<string>(),
    modelNamesByReference: new Map<string, string>(),
    isVariantTitleFirst: false,
  };
  const declaredModels = modelDefinitionService.resolveDeclaredModels(
    config,
    configKeyOrderService.index(document.positions),
    context,
  );
  const definitions = modelDefinitionService.buildModelDefinitions(declaredModels, context);
  return { declaredModels, definitions, diagnostics: collector.list() };
}

describe('ModelDefinitionService', () => {
  it('reads a bare name and a full reference alike, naming each model in PascalCase', async () => {
    const { declaredModels, diagnostics } = await resolveModels(
      "      account: Account\n      primary_account: '#/components/schemas/Account'\n",
    );

    expect(diagnostics).toEqual([]);
    expect(declaredModels.map((model) => [model.name, model.reference])).toEqual([
      ['Account', '#/components/schemas/Account'],
      ['PrimaryAccount', '#/components/schemas/Account'],
    ]);
  });

  it('reports a model whose schema is missing as OAS/ReferenceNotFound and leaves it out', async () => {
    const { declaredModels, diagnostics } = await resolveModels('      ghost: Ghost\n');

    expect(declaredModels).toEqual([]);
    expect(diagnostics.map((diagnostic) => [diagnostic.code, diagnostic.message])).toEqual([
      [
        'OAS/ReferenceNotFound',
        "The reference '#/components/schemas/Ghost' points at nothing in this spec.",
      ],
    ]);
  });

  it('skips an object-form model, whose keys the report already flags', async () => {
    const { declaredModels, diagnostics } = await resolveModels(
      "      account: { openapi_uri: '#/components/schemas/Account' }\n",
    );

    expect(declaredModels).toEqual([]);
    expect(diagnostics).toEqual([]);
  });

  it('defines a declared model whose schema is a bare $ref from the schema at the end of the chain', async () => {
    const { definitions, diagnostics } = await resolveModels(
      '      account_alias: AccountAlias\n',
      referenceChainSpecPath,
    );

    expect(diagnostics).toEqual([]);
    expect(definitions).toEqual([
      {
        name: 'AccountAlias',
        resourceName: 'accounts',
        description: null,
        additionalProperties: null,
        composedModels: [],
        unmergedTypes: [],
        nonObjectType: null,
        properties: [
          {
            wireName: 'id',
            type: {
              kind: TypeReferenceKind.primitive,
              primitive: PrimitiveKind.string,
              format: null,
              constraints: null,
              isNullable: false,
            },
            isRequired: true,
            description: null,
          },
        ],
      },
    ]);
  });

  it('records the resource that declares each model', async () => {
    const { definitions } = await resolveModels(
      '      account: Account\n',
      acmeSpecPath,
      '  ledgers:\n    models:\n      ledger_account: Account\n',
    );

    expect(definitions.map((definition) => [definition.name, definition.resourceName])).toEqual([
      ['Account', 'accounts'],
      ['LedgerAccount', 'ledgers'],
    ]);
  });

  it('escapes ~ and / in a bare model name when it becomes a schema reference', async () => {
    const { diagnostics } = await resolveModels("      odd: 'a~b/c'\n");

    expect(diagnostics.map((diagnostic) => diagnostic.message)).toEqual([
      "The reference '#/components/schemas/a~0b~1c' points at nothing in this spec.",
    ]);
  });
});
