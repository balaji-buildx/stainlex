import {
  type IModelDefinition,
  type IObjectConstraintsModel,
  type IPropertyModel,
  type ISdkModel,
  type TypeReference,
  TypeReferenceKind,
} from '@stainlex/sdk-model';
import {
  createTestValueModule,
  describeUndeclaredRequired,
  type ITestValueContext,
  noFiniteValueReason,
} from '@stainlex/writer-kit';
import { beforeAll, describe, expect, it } from 'vitest';

import { buildFixtureModel } from '../../test/fixture-model.js';
import { skeletonFixtureDirectory, toModelReference } from './python-fixture.spec-support.js';
import { PythonTestValueTypeReader } from './python.test-value-type-reader.js';

/** The Python wording of a required `token` the params type does not take. */
const excludedTokenReason =
  "an object whose required token Python's params type does not take (excluded from Python, or a union of excluded variants only)";

/** The Python wording of an optional union with no variant Python writes. */
const emptiedUnionReason = 'a union every variant of which is excluded from Python';

/** Object keywords naming only `token` as a required name no property declares. */
const undeclaredToken: IObjectConstraintsModel = {
  minProperties: null,
  maxProperties: null,
  undeclaredRequired: ['token'],
  requiredAlternatives: [],
  forbiddenSets: [],
  composedRequired: [],
};

describe('PythonTestValueTypeReader.rewordCause keys its rewording by object, not by text (task 431)', () => {
  const { testValueDeriverService } = createTestValueModule('python');
  let model: ISdkModel;
  let definitions: Map<string, IModelDefinition>;
  let name: IPropertyModel;

  beforeAll(async () => {
    const skeleton = await buildFixtureModel(skeletonFixtureDirectory, ['python']);
    const [card] = skeleton.models;
    const [property] = card?.properties ?? [];
    if (card === undefined || property === undefined) {
      throw new Error('client-core declares Card, with a property');
    }
    name = { ...property, wireName: 'name', isRequired: true };
    const token = { ...name, wireName: 'token', excludedTargets: ['python'] };
    const excludedVariant = {
      name: 'variant_0',
      type: name.type,
      discriminatorValue: null,
      reference: null,
      deprecation: null,
      excludedTargets: ['python'],
      namingOverrides: [],
    };
    const emptied: TypeReference = {
      kind: TypeReferenceKind.union,
      variants: [excludedVariant],
      discriminatorProperty: null,
      isExclusive: false,
      isNullable: false,
      namingOverrides: [],
    };
    const extra: IModelDefinition[] = [
      { ...card, name: 'Locked', properties: [name, token] },
      { ...card, name: 'Genuine', properties: [name], objectConstraints: undeclaredToken },
      { ...card, name: 'Wrapper', properties: [], composedModels: [toModelReference('Locked')] },
      {
        ...card,
        name: 'Sized',
        properties: [name, { ...name, wireName: 'size', isRequired: false, type: emptied }],
      },
      {
        ...card,
        name: 'Nested',
        properties: [
          name,
          { ...name, wireName: 'size', isRequired: false, type: toModelReference('Nested') },
        ],
      },
    ];
    definitions = new Map([card, ...extra].map((definition) => [definition.name, definition]));
    model = { ...skeleton, models: [...definitions.values()] };
  });

  /** A context on one reader, as a test file's arguments share it. */
  const toContext = (
    reader: PythonTestValueTypeReader,
    includesOptional: boolean,
  ): ITestValueContext => ({
    includesOptional,
    model,
    typeReader: reader,
    isCoerced: false,
    modelsInProgress: [],
    findings: { shapes: [], subject: 'method spec.call', specPointer: null },
  });

  /** The reasons a value is blocked or left out for, each as the reader words it. */
  const deriveReasons = (
    reader: PythonTestValueTypeReader,
    type: TypeReference,
    includesOptional = false,
  ): string[] => {
    const outcome = testValueDeriverService.derivePrunedValue(
      reader.toWrittenType(type),
      'field_name',
      toContext(reader, includesOptional),
      null,
    );
    return [...outcome.blocking, ...outcome.leftOut.map(({ cause }) => cause)].map(
      (cause) => reader.rewordCause(cause).reason,
    );
  };

  /** An inline object holding the given properties. */
  const toObject = (properties: readonly IPropertyModel[]): TypeReference => ({
    kind: TypeReferenceKind.object,
    properties: [...properties],
    additionalProperties: null,
    isClosed: false,
    composedModels: [],
    unmergedTypes: [],
    objectConstraints: null,
    isNullable: false,
    description: null,
    isEmptyObject: false,
    nestedName: null,
    hasArraySuffix: false,
    namingOverrides: [],
  });

  it("words a required name excluded from Python as Python's, and the spec's own undeclared name as the deriver's, on one reader", () => {
    const reader = new PythonTestValueTypeReader(definitions);

    expect(deriveReasons(reader, toModelReference('Locked'))).toEqual([excludedTokenReason]);
    expect(deriveReasons(reader, toModelReference('Genuine'))).toEqual([
      describeUndeclaredRequired(['token']),
    ]);
  });

  it("leaves a params body's own undeclared name in the deriver's words after the reader rewrote a same-named one", () => {
    const reader = new PythonTestValueTypeReader(definitions);
    deriveReasons(reader, toModelReference('Locked'));

    const { blocking } = testValueDeriverService.selectParamsFields(
      [],
      undeclaredToken,
      toContext(reader, false),
    );

    expect(blocking.map((cause) => reader.rewordCause(cause).reason)).toEqual([
      describeUndeclaredRequired(['token']),
    ]);
  });

  it("words an excluded required name as Python's through an inline object, a list item, a union's only variant and a composed model", () => {
    const reader = new PythonTestValueTypeReader(definitions);
    const token = { ...name, wireName: 'token', excludedTargets: ['python'] };
    const lockedList: TypeReference = {
      kind: TypeReferenceKind.array,
      items: toModelReference('Locked'),
      minItems: 1,
      maxItems: null,
      isNullable: false,
      namingOverrides: [],
    };
    const lockedOnly: TypeReference = {
      kind: TypeReferenceKind.union,
      variants: [
        {
          name: 'locked',
          type: toModelReference('Locked'),
          discriminatorValue: null,
          reference: null,
          deprecation: null,
          excludedTargets: [],
          namingOverrides: [],
        },
      ],
      discriminatorProperty: null,
      isExclusive: false,
      isNullable: false,
      namingOverrides: [],
    };

    expect(deriveReasons(reader, toObject([name, token]))).toEqual([excludedTokenReason]);
    expect(deriveReasons(reader, lockedList)).toEqual([excludedTokenReason]);
    expect(deriveReasons(reader, lockedOnly)).toEqual([excludedTokenReason]);
    expect(deriveReasons(reader, toModelReference('Wrapper'))).toEqual([excludedTokenReason]);
  });

  it("words an emptied optional union as Python's, and a same-named property with no finite value as the deriver's", () => {
    const reader = new PythonTestValueTypeReader(definitions);

    expect(deriveReasons(reader, toModelReference('Sized'), true)).toEqual([emptiedUnionReason]);
    expect(deriveReasons(reader, toModelReference('Nested'), true)).toEqual([noFiniteValueReason]);
  });
});
