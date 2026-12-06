import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import { createConfigModule, type IStainlessConfig } from '@stainlex/config';
import { DiagnosticCollector, diagnosticCatalogue, type IDiagnostic } from '@stainlex/diagnostics';
import { createOpenapiModule, NodeRemoteDocumentFetcher } from '@stainlex/openapi';
import { createSourcePositionsModule } from '@stainlex/source-positions';
import { describe, expect, it } from 'vitest';

import { normalizerDifferences } from '../constants/normalizer-differences.constant.js';
import { NormalizerDifferenceKind } from '../enums/normalizer-difference-kind.enum.js';
import { TypeReferenceKind } from '../enums/type-reference-kind.enum.js';
import type { IModelDefinition } from '../interfaces/i-model-definition.js';
import type { IPropertyModel } from '../interfaces/i-property-model.js';
import type { ISdkModel } from '../interfaces/i-sdk-model.js';
import type { TypeReference } from '../interfaces/i-type-reference.js';
import { ModelNamingService } from './model-naming.service.js';
import { NamingOverrideExtensionService } from './naming-override-extension.service.js';
import { NormalizerService } from './normalizer.service.js';
import { SchemaDiagnosticService } from './schema-diagnostic.service.js';
import { SchemaExtensionService } from './schema-extension.service.js';
import { TargetAttributeService } from './target-attribute.service.js';
import { buildInlineSdkModel, type IInlineBuild } from './sdk-model-build.spec-support.js';
import { UnionModelService } from './union-model.service.js';

const fixtureDirectory = new URL(
  '../../../../test/fixtures/sdk-model/normalizer/',
  import.meta.url,
);
const { yamlSourceService } = createSourcePositionsModule();
const configModule = createConfigModule(yamlSourceService);
const openapiModule = createOpenapiModule(yamlSourceService, new NodeRemoteDocumentFetcher(null));
const schemaDiagnosticService = new SchemaDiagnosticService(openapiModule.specPointerService);
const modelNamingService = new ModelNamingService();
const namingOverrideExtensionService = new NamingOverrideExtensionService(schemaDiagnosticService);
const schemaExtensionService = new SchemaExtensionService(
  schemaDiagnosticService,
  new TargetAttributeService(),
  namingOverrideExtensionService,
  openapiModule.referenceResolverService,
);
const normalizerService = new NormalizerService({
  editionService: configModule.editionService,
  specPointerService: openapiModule.specPointerService,
  referenceResolverService: openapiModule.referenceResolverService,
  schemaDiagnosticService,
  namingOverrideExtensionService,
  modelNamingService,
  unionModelService: new UnionModelService(
    modelNamingService,
    schemaDiagnosticService,
    schemaExtensionService,
    namingOverrideExtensionService,
  ),
});
const organization = { name: 'normalizer' };

/** Reads one file of the normalizer fixture. */
function readFixture(name: string): string {
  return readFileSync(fileURLToPath(new URL(name, fixtureDirectory)), 'utf8');
}

/** Builds the normalizer fixture's spec with one of its configs. */
async function buildFixture(configName: string): Promise<IInlineBuild> {
  return buildInlineSdkModel(readFixture('openapi.yml'), readFixture(configName));
}

/** Finds a model by name, failing the test when it is missing. */
function findModel(model: ISdkModel, name: string): IModelDefinition {
  const found = model.models.find((definition) => definition.name === name);
  if (found === undefined) {
    throw new Error(`no model ${name}`);
  }
  return found;
}

/** Finds a property of a model by wire name, failing the test when it is missing. */
function findProperty(definition: IModelDefinition, wireName: string): IPropertyModel {
  const found = definition.properties.find((property) => property.wireName === wireName);
  if (found === undefined) {
    throw new Error(`no property ${wireName} on ${definition.name}`);
  }
  return found;
}

/** Finds the type of the create method's `billing_address` body parameter. */
function findBillingAddressType(model: ISdkModel): TypeReference {
  const create = model.resources[0]?.methods.find((method) => method.name === 'create');
  const parameter = create?.parameters.find(({ wireName }) => wireName === 'billing_address');
  if (parameter === undefined) {
    throw new Error('no billing_address parameter');
  }
  return parameter.type;
}

/** A spec where `Address` is a body property of one method and the response root of another. */
const rootReferenceSpec = [
  'openapi: 3.1.0',
  'info: { title: t, version: 1.0.0 }',
  'paths:',
  '  /addresses/validate:',
  '    post:',
  '      requestBody:',
  '        content:',
  '          application/json:',
  '            schema:',
  '              type: object',
  "              properties: { address: { $ref: '#/components/schemas/Address' } }",
  "      responses: { '200': { description: ok } }",
  '  /addresses/{id}:',
  '    get:',
  '      parameters: [{ name: id, in: path, required: true, schema: { type: string } }]',
  '      responses:',
  "        '200':",
  '          description: ok',
  '          content:',
  '            application/json:',
  "              schema: { $ref: '#/components/schemas/Address' }",
  'components:',
  '  schemas:',
  '    Address: { type: object, properties: { line1: { type: string } } }',
  '',
].join('\n');

/** A V2 config binding the two methods of `rootReferenceSpec` in the given order. */
function rootReferenceConfig(methods: readonly string[]): string {
  return [
    'edition: 2026-05-06',
    'organization: { name: t }',
    'resources:',
    '  addresses:',
    '    methods:',
    ...methods.map((method) => `      ${method}`),
    'targets:',
    '  typescript: { package_name: t }',
    '',
  ].join('\n');
}

/**
 * Reports the edition switches of one fixture config, with TypeScript generated, as `lint` and
 * `build` do.
 */
function reportFixtureSwitches(configName: string): readonly IDiagnostic[] {
  const collector = new DiagnosticCollector(diagnosticCatalogue);
  const document = configModule.configLoaderService.load(
    fileURLToPath(new URL(configName, fixtureDirectory)),
    collector,
  );
  const config = configModule.configValidationService.validate(document, collector);
  if (config === null) {
    throw new Error(`${configName} did not validate`);
  }
  const editions = configModule.editionService.resolve(config, collector, document.positions);
  const findings = new DiagnosticCollector(diagnosticCatalogue);
  configModule.editionService.reportUnhonouredSwitches(
    { config, editions, positions: document.positions, generatedTargets: ['typescript'] },
    findings,
  );
  return findings.list();
}

/** The pointers of every `Schema/NormalizerV1Difference` finding, in output order. */
function listDifferencePointers(diagnostics: readonly IDiagnostic[]): Array<string | undefined> {
  return diagnostics
    .filter(({ code }) => code === 'Schema/NormalizerV1Difference')
    .map(({ location }) => location.spec?.jsonPointer);
}

describe('NormalizerService.isV2', () => {
  const { positions } = configModule.configLoaderService.load(
    fileURLToPath(new URL('normalizer-v2.stainless.yml', fixtureDirectory)),
    new DiagnosticCollector(diagnosticCatalogue),
  );
  const resolve = (config: IStainlessConfig): boolean =>
    normalizerService.isV2(
      configModule.editionService.resolve(
        config,
        new DiagnosticCollector(diagnosticCatalogue),
        positions,
      ),
      config,
    );

  it('is on from edition 2026-05-06, off before it and off with settings.normalizer v1', () => {
    expect(resolve({ organization, edition: '2026-05-06' })).toBe(true);
    expect(resolve({ organization, edition: '2026-02-23' })).toBe(false);
    expect(resolve({ organization })).toBe(false);
    expect(resolve({ organization, edition: '2026-05-06', settings: { normalizer: 'v1' } })).toBe(
      false,
    );
  });
});

describe('normalizerDifferences', () => {
  it('lists the six documented v1 bugs, three of them pinned', () => {
    expect(normalizerDifferences.map(({ kind }) => kind)).toEqual([
      NormalizerDifferenceKind.changedMeaning,
      NormalizerDifferenceKind.inconsistentSimplification,
      NormalizerDifferenceKind.duplicatedInlinedTypes,
      NormalizerDifferenceKind.droppedIntersectionMembers,
      NormalizerDifferenceKind.orphanedDiagnosticLocations,
      NormalizerDifferenceKind.genericMetadataWins,
    ]);
    expect(
      normalizerDifferences.filter(({ isPinned }) => isPinned).map(({ kind }) => kind),
    ).toEqual([
      NormalizerDifferenceKind.inconsistentSimplification,
      NormalizerDifferenceKind.duplicatedInlinedTypes,
      NormalizerDifferenceKind.genericMetadataWins,
    ]);
  });
});

describe('duplicatedInlinedTypes', () => {
  it('shares no type for a $ref’d type: string schema that lists properties, a string under both (T18, M6)', async () => {
    const specYaml = [
      'openapi: 3.0.3',
      'info: { title: Notes, version: 1.0.0 }',
      'paths:',
      '  /notes:',
      '    post:',
      '      requestBody:',
      '        content:',
      '          application/json:',
      '            schema:',
      '              type: object',
      "              properties: { first: { $ref: '#/components/schemas/Note' }, second: { $ref: '#/components/schemas/Note' } }",
      "      responses: { '204': { description: Done. } }",
      'components:',
      '  schemas:',
      '    Note: { type: string, properties: { text: { type: string } } }',
      '',
    ].join('\n');
    const configYaml = (normalizer: string): string =>
      [
        'edition: 2026-05-06',
        `settings: { normalizer: ${normalizer} }`,
        'organization: { name: notes }',
        'environments: { production: https://api.notes.example }',
        'resources:',
        '  notes:',
        '    methods:',
        '      create: post /notes',
        'targets:',
        '  typescript: { package_name: notes }',
        '',
      ].join('\n');

    const [v1, v2] = await Promise.all([
      buildInlineSdkModel(specYaml, configYaml('v1')),
      buildInlineSdkModel(specYaml, configYaml('v2')),
    ]);

    expect(v1.diagnostics.filter(({ code }) => code === 'Schema/NormalizerV1Difference')).toEqual(
      [],
    );
    expect(v2.model.models.map(({ name }) => name)).toEqual([]);
    expect(v2.model.resources[0]?.methods[0]?.parameters.map(({ type }) => type.kind)).toEqual([
      TypeReferenceKind.primitive,
      TypeReferenceKind.primitive,
    ]);
  });

  it('v1 raises Schema/NormalizerV1Difference at both uses of a $ref’d non-model schema and inlines each', async () => {
    const { model, diagnostics } = await buildFixture('normalizer-v1.stainless.yml');

    const shipping = findProperty(findModel(model, 'Customer'), 'shipping_address').type;
    const billing = findBillingAddressType(model);
    expect([shipping.kind, billing.kind]).toEqual([
      TypeReferenceKind.object,
      TypeReferenceKind.object,
    ]);
    expect(model.models.map(({ name }) => name)).toEqual(['Customer', 'Plan']);
    expect(listDifferencePointers(diagnostics)).toEqual(
      expect.arrayContaining([
        '/paths/~1customers/post/requestBody/content/application~1json/schema/properties/billing_address',
        '/components/schemas/Customer/properties/shipping_address',
      ]),
    );
    const duplicateFindings = diagnostics.filter(
      ({ code, message }) =>
        code === 'Schema/NormalizerV1Difference' && message.includes('Address'),
    );
    expect(duplicateFindings).toHaveLength(2);
    expect(duplicateFindings[0]?.message).toMatch(/normalizer v2/);
  });

  it('v2 shares one type for both uses, declared once with the schema’s name', async () => {
    const { model, diagnostics } = await buildFixture('normalizer-v2.stainless.yml');

    const shared = {
      kind: TypeReferenceKind.model,
      name: 'Address',
      isNullable: false,
      isEmptyObject: false,
    };
    expect(findProperty(findModel(model, 'Customer'), 'shipping_address').type).toEqual(shared);
    expect(findBillingAddressType(model)).toEqual(shared);
    const address = findModel(model, 'Address');
    expect(address).toMatchObject({
      resourcePath: ['$shared'],
      description: 'A postal address.',
    });
    expect(address.properties.map(({ wireName }) => wireName)).toEqual(['line1', 'city']);
    expect(model.models.map(({ name }) => name)).toEqual(['Customer', 'Plan', 'Address']);
    expect(listDifferencePointers(diagnostics)).toEqual([]);
  });

  it('v2 raises one Config/NormalizerV2Unverified for the build, at the edition key; v1 none', () => {
    const listCaveats = (configName: string): Array<Array<string | undefined>> =>
      reportFixtureSwitches(configName)
        .filter(({ code }) => code === 'Config/NormalizerV2Unverified')
        .map(({ code, location }) => [code, location.config?.keyPath]);

    expect(listCaveats('normalizer-v2.stainless.yml')).toEqual([
      ['Config/NormalizerV2Unverified', 'edition'],
    ]);
    expect(listCaveats('normalizer-v1.stainless.yml')).toEqual([]);
  });

  it('a method’s response root keeps its inferred name under v2, whichever use comes first (M37)', async () => {
    const methodOrders = [
      ['validate: post /addresses/validate', 'retrieve: get /addresses/{id}'],
      ['retrieve: get /addresses/{id}', 'validate: post /addresses/validate'],
    ];

    for (const methods of methodOrders) {
      const { model, diagnostics } = await buildInlineSdkModel(
        rootReferenceSpec,
        rootReferenceConfig(methods),
      );
      const retrieve = model.resources[0]?.methods.find(({ name }) => name === 'retrieve');
      const validate = model.resources[0]?.methods.find(({ name }) => name === 'validate');

      expect(retrieve?.responseTypeName).toBe('AddressRetrieveResponse');
      expect(retrieve?.responseType?.kind).toBe(TypeReferenceKind.object);
      expect(validate?.parameters.find(({ wireName }) => wireName === 'address')?.type).toEqual({
        kind: TypeReferenceKind.model,
        name: 'Address',
        isNullable: false,
        isEmptyObject: false,
      });
      expect(listDifferencePointers(diagnostics)).toEqual([]);
    }
  });

  it('v2 still merges an allOf entry and keeps a method’s inferred response name', async () => {
    const spec = [
      'openapi: 3.1.0',
      'info: { title: t, version: 1.0.0 }',
      'paths:',
      '  /things:',
      '    get:',
      '      responses:',
      "        '200':",
      '          description: ok',
      '          content:',
      '            application/json:',
      "              schema: { $ref: '#/components/schemas/Thing' }",
      'components:',
      '  schemas:',
      '    Base: { type: object, properties: { id: { type: string } } }',
      '    Thing:',
      '      type: object',
      "      allOf: [{ $ref: '#/components/schemas/Base' }]",
      '      properties: { name: { type: string } }',
      '',
    ].join('\n');
    const config = [
      'edition: 2026-05-06',
      'organization: { name: t }',
      'resources:',
      '  things:',
      '    methods: { list: get /things }',
      'targets:',
      '  typescript: { package_name: t }',
      '',
    ].join('\n');

    const { model } = await buildInlineSdkModel(spec, config);

    const list = model.resources[0]?.methods[0];
    expect(list?.responseTypeName).toBe('ThingListResponse');
    expect(list?.responseType).toMatchObject({
      kind: TypeReferenceKind.object,
      composedModels: [],
    });
    expect(model.models).toEqual([]);
  });
});

describe('genericMetadataWins', () => {
  it('v1 keeps the referenced description at a nullable reference and warns; v2 keeps the site’s', async () => {
    const v1 = await buildFixture('normalizer-v1.stainless.yml');
    const v2 = await buildFixture('normalizer-v2.stainless.yml');

    expect(findProperty(findModel(v1.model, 'Customer'), 'plan').description).toBe(
      'A billing plan.',
    );
    expect(listDifferencePointers(v1.diagnostics)).toContain(
      '/components/schemas/Customer/properties/plan',
    );
    expect(findProperty(findModel(v2.model, 'Customer'), 'plan').description).toBe(
      'The plan the customer is on, or null before they choose one.',
    );
  });

  it('v1 keeps the inline variant’s description at a nullable inline schema and warns; v2 keeps the site’s (432-D)', async () => {
    const v1 = await buildFixture('normalizer-v1.stainless.yml');
    const v2 = await buildFixture('normalizer-v2.stainless.yml');

    expect(findProperty(findModel(v1.model, 'Customer'), 'seats').description).toBe(
      'A whole number of seats.',
    );
    expect(listDifferencePointers(v1.diagnostics)).toContain(
      '/components/schemas/Customer/properties/seats',
    );
    expect(findProperty(findModel(v2.model, 'Customer'), 'seats').description).toBe(
      'How many seats the customer has, or null for no limit.',
    );
  });

  it('a reference with no description of its own takes the referenced one under both', async () => {
    const v1 = await buildFixture('normalizer-v1.stainless.yml');
    const v2 = await buildFixture('normalizer-v2.stainless.yml');

    expect(findProperty(findModel(v1.model, 'Customer'), 'shipping_address').description).toBe(
      'A postal address.',
    );
    expect(findProperty(findModel(v2.model, 'Customer'), 'shipping_address').description).toBe(
      'A postal address.',
    );
  });
});
