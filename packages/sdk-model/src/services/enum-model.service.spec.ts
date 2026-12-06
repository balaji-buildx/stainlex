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

import { PrimitiveKind } from '../enums/primitive-kind.enum.js';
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

interface ITypedSchema {
  type: TypeReference;
  findings: ReadonlyArray<readonly string[]>;
}

/**
 * Types one inline schema against the shapes spec, as a property of the `Payment` schema.
 *
 * @param schema - the schema to type.
 * @returns its type and each finding as `[code, severity]`.
 */
async function typeSchema(schema: IOpenApiSchema): Promise<ITypedSchema> {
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
    modelNamesByReference: new Map(),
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
    'Payment',
    'properties',
    'status',
  ]);
  return {
    type,
    findings: collector.list().map(({ code, severity }) => [code, severity]),
  };
}

describe('EnumModelService', () => {
  it('reads x-stainless-renameMap, x-enum-descriptions and x-stainless-enum-deprecations at each original index, past a null', async () => {
    const { type, findings } = await typeSchema({
      type: 'integer',
      enum: [1, null, 2],
      'x-stainless-renameMap': { one: 1, two: 2 },
      'x-enum-descriptions': ['The first.', 'Nothing.', 'The second.'],
      'x-stainless-enum-deprecations': [false, false, 'Use 1.'],
    });

    expect(findings).toEqual([]);
    expect(type).toEqual({
      kind: TypeReferenceKind.enum,
      primitive: PrimitiveKind.integer,
      isNullable: true,
      isNominal: false,
      members: [
        { value: 1, name: 'one', description: 'The first.', deprecation: null },
        { value: 2, name: 'two', description: 'The second.', deprecation: 'Use 1.' },
      ],
      namingOverrides: [],
    });
  });

  it('ignores an x-stainless-renameMap, x-enum-descriptions or x-stainless-enum-deprecations of the wrong JSON kind, which the extension scan reports', async () => {
    const { type } = await typeSchema({
      type: 'string',
      enum: ['a', 'b'],
      'x-stainless-renameMap': 'abc',
      'x-enum-descriptions': 'ab',
      'x-stainless-enum-deprecations': 'ab',
    });

    expect(type).toMatchObject({
      kind: TypeReferenceKind.enum,
      members: [
        { value: 'a', name: null, description: null, deprecation: null },
        { value: 'b', name: null, description: null, deprecation: null },
      ],
    });
  });

  it('a one-member enum is Schema/EnumHasOneMember; with x-stainless-const it is a constant instead', async () => {
    const plain = await typeSchema({ type: 'string', enum: ['only'] });
    const constant = await typeSchema({
      type: 'string',
      enum: ['only'],
      'x-stainless-const': true,
    });

    expect(plain.findings).toEqual([['Schema/EnumHasOneMember', DiagnosticSeverity.note]]);
    expect(constant).toEqual({
      type: {
        kind: TypeReferenceKind.constant,
        value: 'only',
        isNullable: false,
        isNominal: false,
        isAutoFilled: true,
      },
      findings: [],
    });
  });

  it('x-stainless-const on several members is Schema/ConstEnumHasMultipleMembers and the enum stays an enum', async () => {
    const { type, findings } = await typeSchema({
      enum: ['a', 'b'],
      'x-stainless-const': true,
    });

    expect(findings).toEqual([['Schema/ConstEnumHasMultipleMembers', DiagnosticSeverity.warning]]);
    expect(type.kind).toBe(TypeReferenceKind.enum);
  });

  it('an all-null enum is Schema/EnumIsAmbiguous and its enum is ignored', async () => {
    const { type, findings } = await typeSchema({ type: 'string', enum: [null] });

    expect(findings).toEqual([['Schema/EnumIsAmbiguous', DiagnosticSeverity.warning]]);
    expect(type).toMatchObject({
      kind: TypeReferenceKind.primitive,
      primitive: PrimitiveKind.string,
    });
  });

  it('members of mixed types are Schema/InconsistentEnumMembers and the type is unknown', async () => {
    const { type, findings } = await typeSchema({ enum: ['a', 1] });

    expect(findings).toEqual([['Schema/InconsistentEnumMembers', DiagnosticSeverity.error]]);
    expect(type).toMatchObject({
      kind: TypeReferenceKind.primitive,
      primitive: PrimitiveKind.unknown,
    });
  });

  it('an object or array member is Schema/EnumMemberTypeNotValid at that member and left out', async () => {
    const { type, findings } = await typeSchema({ enum: ['a', { b: 1 }, ['c'], 'd'] });

    expect(findings).toEqual([
      ['Schema/EnumMemberTypeNotValid', DiagnosticSeverity.note],
      ['Schema/EnumMemberTypeNotValid', DiagnosticSeverity.note],
    ]);
    expect(type).toMatchObject({
      kind: TypeReferenceKind.enum,
      members: [{ value: 'a' }, { value: 'd' }],
    });
  });

  it('an enum of objects only, and a non-scalar const, are reported and read without them', async () => {
    const objects = await typeSchema({ type: 'string', enum: [{ a: 1 }] });
    const constant = await typeSchema({ type: 'string', const: { a: 1 } });

    expect(objects.findings).toEqual([['Schema/EnumMemberTypeNotValid', DiagnosticSeverity.note]]);
    expect(constant.findings).toEqual([['Schema/EnumMemberTypeNotValid', DiagnosticSeverity.note]]);
    expect(objects.type).toMatchObject({ primitive: PrimitiveKind.string });
    expect(constant.type).toMatchObject({ primitive: PrimitiveKind.string });
  });

  it('a const beside an enum that disagrees is Schema/ConstAndEnumMismatch and the const wins', async () => {
    const mismatch = await typeSchema({ type: 'string', const: 'a', enum: ['a', 'b'] });
    const agreeing = await typeSchema({ type: 'string', const: 'a', enum: ['a'] });

    expect(mismatch).toEqual({
      type: {
        kind: TypeReferenceKind.constant,
        value: 'a',
        isNullable: false,
        isNominal: false,
        isAutoFilled: false,
      },
      findings: [['Schema/ConstAndEnumMismatch', DiagnosticSeverity.warning]],
    });
    expect(agreeing.findings).toEqual([]);
  });
});
