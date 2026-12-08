import { fileURLToPath } from 'node:url';

import {
  DiagnosticCollector,
  diagnosticCatalogue,
  DiagnosticSeverity,
} from '@stainlex/diagnostics';
import {
  createOpenapiModule,
  type IOpenApiSchema,
  NodeRemoteDocumentFetcher,
} from '@stainlex/openapi';
import { createSourcePositionsModule } from '@stainlex/source-positions';
import { describe, expect, it } from 'vitest';

import { TypeReferenceKind } from '../enums/type-reference-kind.enum.js';
import type { ISchemaContext } from '../interfaces/i-schema-context.js';
import type { TypeReference } from '../interfaces/i-type-reference.js';
import { createTypeReferenceService, defaultCasing } from './type-reference.spec-support.js';

const specPath = fileURLToPath(
  new URL('../../../../test/fixtures/sdk-model/shapes/openapi.yml', import.meta.url),
);
const openapiModule = createOpenapiModule(
  createSourcePositionsModule().yamlSourceService,
  new NodeRemoteDocumentFetcher(null),
);
const typeReferenceService = createTypeReferenceService(openapiModule);
const cardReference = { $ref: '#/components/schemas/CardPayment' };
const bankReference = { $ref: '#/components/schemas/BankPayment' };

interface ITypedUnion {
  type: TypeReference;
  findings: ReadonlyArray<readonly string[]>;
}

/**
 * Types one union schema against the shapes spec.
 *
 * @param schema - the union.
 * @param modelNamesByReference - the declared models.
 * @returns its type and each finding as `[code, severity]`.
 */
async function typeUnion(
  schema: IOpenApiSchema,
  modelNamesByReference: ReadonlyMap<string, string> = new Map(),
): Promise<ITypedUnion> {
  const collector = new DiagnosticCollector(diagnosticCatalogue);
  const spec = await openapiModule.specLoaderService.load(
    {
      specPaths: [specPath],
      allowRemoteRefs: false,
      readPaths: [],
      transforms: [],
      configPositions: null,
    },
    collector,
  );
  if (spec === null) {
    throw new Error('the shapes spec did not load');
  }
  const context: ISchemaContext = {
    spec,
    collector,
    reportedSchemaFindings: new Set(),
    modelNamesByReference,
    modelNamesByDuplicatePointer: new Map(),
    propertyOnlyNullableReferences: new Set<string>(),
    isVariantTitleFirst: true,
    namingOverrideCarriers: new Map(),
    sharedTypes: null,
    ownModelPointer: null,
    direction: null,
    isMultipartBody: false,
    casing: defaultCasing,
    reservedTypeNames: [],
    generatedTargets: ['typescript'],
  };
  const type = typeReferenceService.buildTypeReference(schema, context, [
    'components',
    'schemas',
    'PaymentMethod',
  ]);
  return { type, findings: collector.list().map(({ code, severity }) => [code, severity]) };
}

/**
 * Names a union's variants.
 *
 * @param type - a union.
 * @returns the names, in spec order.
 */
function listVariantNames(type: TypeReference): readonly string[] {
  return type.kind === TypeReferenceKind.union ? type.variants.map(({ name }) => name) : [];
}

describe('UnionModelService', () => {
  it('a model name outranks x-stainless-variantName, which outranks the title', async () => {
    const { type } = await typeUnion(
      { anyOf: [cardReference, { ...bankReference, 'x-stainless-variantName': 'Iban' }] },
      new Map([['#/components/schemas/CardPayment', 'StoredCard']]),
    );

    expect(listVariantNames(type)).toEqual(['StoredCard', 'Iban']);
    expect(type).toMatchObject({
      variants: [{ type: { kind: TypeReferenceKind.model, name: 'StoredCard' } }, {}],
    });
  });

  it('an unnameable variant is UnionVariant<n> with Schema/CannotInferUnionVariantName', async () => {
    const { type, findings } = await typeUnion({ oneOf: [cardReference, { type: 'string' }] });

    expect(listVariantNames(type)).toEqual(['Card', 'UnionVariant1']);
    expect(findings).toEqual([['Schema/CannotInferUnionVariantName', DiagnosticSeverity.warning]]);
  });

  it('a variant without the discriminator property is Schema/DiscriminatedUnionVariantMissingProperty', async () => {
    const { type, findings } = await typeUnion({
      oneOf: [
        cardReference,
        { type: 'object', title: 'Cash', properties: { amount: { type: 'integer' } } },
      ],
      discriminator: {
        propertyName: 'type',
        mapping: { plastic: '#/components/schemas/CardPayment' },
      },
    });

    expect(findings).toEqual([
      ['Schema/DiscriminatedUnionVariantMissingProperty', DiagnosticSeverity.warning],
    ]);
    expect(type).toMatchObject({
      discriminatorProperty: 'type',
      variants: [{ discriminatorValue: 'plastic' }, { discriminatorValue: null }],
    });
  });

  it('one schema beside {type: null} is that schema made nullable; a nullable union keeps its variants', async () => {
    const single = await typeUnion({ oneOf: [{ type: 'null' }, { type: 'string' }] });
    const union = await typeUnion({ oneOf: [cardReference, bankReference, { type: 'null' }] });

    expect(single.type).toMatchObject({ kind: TypeReferenceKind.primitive, isNullable: true });
    expect(union.type).toMatchObject({ kind: TypeReferenceKind.union, isNullable: true });
    expect(listVariantNames(union.type)).toEqual(['Card', 'Bank']);
  });

  it("OpenAPI's Pet, Cat and Dog raise no missing-property warning, the variants declared or not", async () => {
    const petUnion: IOpenApiSchema = {
      oneOf: [{ $ref: '#/components/schemas/Cat' }, { $ref: '#/components/schemas/Dog' }],
      discriminator: { propertyName: 'petType' },
    };
    const pet: [string, string] = ['#/components/schemas/Pet', 'Pet'];

    const undeclared = await typeUnion(petUnion, new Map([pet]));
    const declared = await typeUnion(
      petUnion,
      new Map([pet, ['#/components/schemas/Cat', 'Cat'], ['#/components/schemas/Dog', 'Dog']]),
    );

    expect(undeclared.findings).toEqual([]);
    expect(declared.findings).toEqual([]);
    expect(listVariantNames(undeclared.type)).toEqual(['Cat', 'Dog']);
    expect(declared.type).toMatchObject({
      variants: [{ discriminatorValue: 'Cat' }, { discriminatorValue: 'Dog' }],
    });
  });

  it('the 3.1 form {type: [null]} makes the union nullable like {type: null}', async () => {
    const { type } = await typeUnion({ anyOf: [{ type: ['null'] }, { type: 'string' }] });

    expect(type).toMatchObject({ kind: TypeReferenceKind.primitive, isNullable: true });
  });

  it('a one-entry oneOf with a discriminator keeps the discriminator as a one-variant union', async () => {
    const { type } = await typeUnion({
      oneOf: [cardReference],
      discriminator: { propertyName: 'type' },
    });

    expect(type).toMatchObject({
      kind: TypeReferenceKind.union,
      discriminatorProperty: 'type',
      variants: [{ name: 'Card', discriminatorValue: 'card' }],
    });
  });

  it('marks a oneOf exclusive and an anyOf not, so a test value can match one variant only (T8a)', async () => {
    const oneOf = await typeUnion({ oneOf: [{ type: 'string' }, { type: 'integer' }] });
    const anyOf = await typeUnion({ anyOf: [{ type: 'string' }, { type: 'integer' }] });

    expect([oneOf.type, anyOf.type]).toMatchObject([{ isExclusive: true }, { isExclusive: false }]);
  });

  it('a variant that is itself a union raises no missing-property warning', async () => {
    const { findings } = await typeUnion({
      oneOf: [cardReference, { title: 'Either', oneOf: [cardReference, bankReference] }],
      discriminator: { propertyName: 'type' },
    });

    expect(findings).toEqual([]);
  });
});
