import {
  type IModelDefinition,
  type IParameterModel,
  type IPrimitiveTypeReference,
  type ISdkModel,
  type IValueConstraintsModel,
  ModelNamingService,
  PrimitiveKind,
  type TypeReference,
  TypeReferenceKind,
} from '@stainlex/sdk-model';
import { createTestValueModule, type ITestValueContext } from '@stainlex/writer-kit';
import { beforeAll, describe, expect, it } from 'vitest';

import { buildFixtureModel } from '../../test/fixture-model.js';
import {
  buildAliasModels,
  skeletonFixtureDirectory,
  toModelReference,
} from './python-fixture.spec-support.js';
import { PythonNamingService } from './python-naming.service.js';
import { PythonTestValueService } from './python-test-value.service.js';
import { PythonTestValueTypeReader } from './python.test-value-type-reader.js';

/** No constraint at all. */
const unconstrained: IValueConstraintsModel = {
  minimum: null,
  maximum: null,
  isMinimumExclusive: false,
  isMaximumExclusive: false,
  minLength: null,
  maxLength: null,
  pattern: null,
};

/** A primitive type, with a format and constraints. */
function toPrimitive(
  primitive: PrimitiveKind,
  format: string | null = null,
  constraints: Partial<IValueConstraintsModel> | null = null,
): IPrimitiveTypeReference {
  return {
    kind: TypeReferenceKind.primitive,
    primitive,
    format,
    constraints: constraints === null ? null : { ...unconstrained, ...constraints },
    isNullable: false,
    isRecursionCut: false,
  };
}

/** A union of the types given, exclusive or not, with no discriminator. */
function toUnion(isExclusive: boolean, types: readonly TypeReference[]): TypeReference {
  return {
    kind: TypeReferenceKind.union,
    variants: types.map((type, index) => ({
      name: `variant_${index}`,
      type,
      discriminatorValue: null,
      reference: null,
      deprecation: null,
      excludedTargets: [],
      namingOverrides: [],
    })),
    discriminatorProperty: null,
    isExclusive,
    isNullable: false,
    namingOverrides: [],
  };
}

/** What deriving and writing one value gives: its Python text, and the reasons left out or blocking. */
interface IWrittenOutcome {
  text: string | null;
  leftOut: string[];
  blocking: string[];
}

describe('PythonTestValueService through the writer-kit deriver (task 474)', () => {
  const { testValueDeriverService } = createTestValueModule('python');
  const service = new PythonTestValueService(new PythonNamingService(new ModelNamingService()));
  let model: ISdkModel;
  let definitions: Map<string, IModelDefinition>;

  beforeAll(async () => {
    const skeleton = await buildFixtureModel(skeletonFixtureDirectory, ['python']);
    const [card] = skeleton.models;
    const [property] = card?.properties ?? [];
    if (card === undefined || property === undefined) {
      throw new Error('client-core declares Card, with a property');
    }
    const optionalNote = { ...property, wireName: 'note', isRequired: false };
    const extra: IModelDefinition[] = [
      {
        ...card,
        name: 'Node',
        properties: [
          { ...property, wireName: 'label', isRequired: true },
          { ...property, wireName: 'parent', isRequired: false, type: toModelReference('Node') },
        ],
      },
      {
        ...card,
        name: 'Loop',
        properties: [
          { ...property, wireName: 'next', isRequired: true, type: toModelReference('Loop') },
        ],
      },
      {
        ...card,
        name: 'Prefs',
        properties: [optionalNote],
        objectConstraints: {
          minProperties: 1,
          maxProperties: null,
          undeclaredRequired: [],
          requiredAlternatives: [],
          forbiddenSets: [],
          composedRequired: [],
        },
      },
      {
        ...card,
        name: 'Pet',
        properties: [
          { ...property, wireName: 'id', isRequired: true, isReadOnly: true },
          { ...property, wireName: 'name', isRequired: true },
          { ...property, wireName: 'secret', isRequired: false, excludedTargets: ['python'] },
        ],
      },
      {
        ...card,
        name: 'Locked',
        properties: [
          { ...property, wireName: 'name', isRequired: true },
          { ...property, wireName: 'token', isRequired: true, excludedTargets: ['python'] },
        ],
      },
      {
        ...card,
        name: 'Hidden',
        objectConstraints: {
          minProperties: null,
          maxProperties: null,
          undeclaredRequired: ['secret'],
          requiredAlternatives: [],
          forbiddenSets: [],
          composedRequired: [],
        },
      },
    ];
    definitions = new Map(
      [card, ...extra, ...buildAliasModels(card)].map((definition) => [
        definition.name,
        definition,
      ]),
    );
    model = { ...skeleton, models: [...definitions.values()] };
  });

  /** Derives, prunes and writes a body value, as a test with or without its optional params. */
  const write = (
    type: TypeReference,
    example: IParameterModel['example'] = null,
    includesOptional = false,
  ): IWrittenOutcome => {
    const reader = new PythonTestValueTypeReader(definitions);
    const context: ITestValueContext = {
      includesOptional,
      model,
      typeReader: reader,
      isCoerced: false,
      modelsInProgress: [],
      findings: { shapes: [], subject: 'method spec.call', specPointer: null },
    };
    const outcome = testValueDeriverService.derivePrunedValue(
      reader.toWrittenType(type),
      'field_name',
      context,
      example,
    );
    return {
      text: outcome.result === null ? null : service.writeValue(outcome.result),
      leftOut: outcome.leftOut.map(({ wireName }) => wireName),
      blocking: outcome.blocking.map((cause) => reader.rewordCause(cause).reason),
    };
  };

  it('writes scalars as Python literals, a file as the example bytes, lists and dicts', () => {
    expect(write(toPrimitive(PrimitiveKind.boolean)).text).toBe('True');
    expect(write(toPrimitive(PrimitiveKind.file)).text).toBe('b"Example data"');
    expect(write(toModelReference('Card')).text).toBe('{"id": "id"}');
    expect(write(toModelReference('Card'), null, true).text).toBe('{"id": "id", "name": "name"}');
    expect(write(toModelReference('Drawing')).text).toBe('{"shape": {"kind": "circle"}}');
  });

  it('derives a string its pattern accepts, which 421 refused (ON-67)', () => {
    const { text } = write(
      toPrimitive(PrimitiveKind.string, null, { pattern: '^[A-Z]{3}-[0-9]{2}$' }),
    );

    expect(text).toMatch(/^"[A-Z]{3}-[0-9]{2}"$/);
  });

  it('derives base64 for the byte format, which 421 refused (ON-67)', () => {
    const { text } = write(toPrimitive(PrimitiveKind.string, 'byte'));

    expect(text).toMatch(/^"[A-Za-z0-9+/]+={0,2}"$/);
  });

  it('derives a oneOf value that matches one variant alone, which 421 refused, and blocks on none (ON-67)', () => {
    const exclusive = toUnion(true, [
      toPrimitive(PrimitiveKind.string),
      toPrimitive(PrimitiveKind.integer),
    ]);
    const overlapping = toUnion(true, [
      toPrimitive(PrimitiveKind.number),
      toPrimitive(PrimitiveKind.integer),
    ]);

    expect(write(exclusive).text).toBe('"field_name"');
    expect(write(overlapping)).toEqual({
      text: null,
      leftOut: [],
      blocking: ['a oneOf value that may match variant_0, variant_1'],
    });
  });

  it('takes a valid object example, which 421 refused, and derives in place of an invalid one', () => {
    expect(write(toModelReference('Card'), { id: 'card_1', name: 'Main' }).text).toBe(
      '{"id": "card_1", "name": "Main"}',
    );
    expect(write(toModelReference('Card'), { id: 'card_1', secret: 'x' }).text).toBe(
      '{"id": "id"}',
    );
  });

  it('refuses an example of the wrong format shape and derives instead (format checks)', () => {
    const dateTime = toPrimitive(PrimitiveKind.string, 'date-time');

    expect(write(dateTime, 'soon').text).not.toBe('"soon"');
    expect(write(dateTime, 'soon').text).toBe(write(dateTime).text);
    expect(write(dateTime, '2025-02-03T04:05:06Z').text).toBe('"2025-02-03T04:05:06Z"');
  });

  it('judges a byte, email, uri, hostname or ipv6 example by the rule Prism checks (fix round 1, L1)', () => {
    const byte = toPrimitive(PrimitiveKind.string, 'byte');
    const cases: ReadonlyArray<readonly [string, string, string]> = [
      ['byte', 'abc', 'YWJj'],
      ['email', 'pat@example', 'pat@example.com'],
      ['uri', 'example:', 'https://example.com/a'],
      ['hostname', '-bad-.example', 'api.example.com'],
      ['ipv6', '1:2:3', '2001:db8::2'],
    ];

    expect(write(byte, 'abc').text).toBe(write(byte).text);
    for (const [format, refused, accepted] of cases) {
      const type = toPrimitive(PrimitiveKind.string, format);
      expect(write(type, refused).text).not.toBe(JSON.stringify(refused));
      expect(write(type, accepted).text).toBe(JSON.stringify(accepted));
    }
  });

  it('refuses a date-time example whose hour is past 23, as Prism does (fix round 2, N1)', () => {
    const dateTime = toPrimitive(PrimitiveKind.string, 'date-time');

    expect(write(dateTime, '2024-01-01T25:00:00Z').text).toBe(write(dateTime).text);
    expect(write(dateTime, '2024-01-01T24:00:00Z').text).toBe(write(dateTime).text);
    expect(write(dateTime, '2024-01-01T23:59:59Z').text).toBe('"2024-01-01T23:59:59Z"');
  });

  it('fills an object its minProperties needs, which 421 refused (objectConstraints)', () => {
    expect(write(toModelReference('Prefs')).text).toBe('{"note": "note"}');
  });

  it('sends no key the params TypedDict leaves out: readOnly, or excluded from Python (fix round 1, L2)', () => {
    expect(write(toModelReference('Pet')).text).toBe('{"name": "name"}');
    expect(write(toModelReference('Pet'), null, true).text).toBe('{"name": "name"}');
    expect(write(toModelReference('Locked')).text).toBeNull();
    expect(write(toModelReference('Locked')).blocking).toEqual([
      "an object whose required token Python's params type does not take (excluded from Python, or a union of excluded variants only)",
    ]);
  });

  it('words an optional union with no variant Python writes as such (fix round 2, n4)', () => {
    const excludedOnly = toUnion(false, [toPrimitive(PrimitiveKind.integer)]);
    const emptied: TypeReference =
      excludedOnly.kind === TypeReferenceKind.union
        ? {
            ...excludedOnly,
            variants: excludedOnly.variants.map((variant) => ({
              ...variant,
              excludedTargets: ['python'],
            })),
          }
        : excludedOnly;
    const reader = new PythonTestValueTypeReader(definitions);
    const template = definitions.get('Card')?.properties[0];
    if (template === undefined) {
      throw new Error('Card has a property');
    }
    const holder: TypeReference = {
      kind: TypeReferenceKind.object,
      properties: [
        { ...template, wireName: 'size', isRequired: false, type: emptied },
        { ...template, wireName: 'name', isRequired: true },
      ],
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
    };
    const outcome = testValueDeriverService.derivePrunedValue(
      reader.toWrittenType(holder),
      'holder',
      {
        includesOptional: true,
        model,
        typeReader: reader,
        isCoerced: false,
        modelsInProgress: [],
        findings: { shapes: [], subject: 'method spec.call', specPointer: null },
      },
      null,
    );

    expect(outcome.result === null ? null : service.writeValue(outcome.result)).toBe(
      '{"name": "name"}',
    );
    expect(outcome.leftOut.map(({ cause }) => reader.rewordCause(cause).reason)).toEqual([
      'a union every variant of which is excluded from Python',
    ]);
  });

  it('takes no union variant excluded from Python (fix round 1, L2)', () => {
    const union = toUnion(false, [
      toPrimitive(PrimitiveKind.integer),
      toPrimitive(PrimitiveKind.string),
    ]);
    const reader = new PythonTestValueTypeReader(definitions);
    const [first, second] = union.kind === TypeReferenceKind.union ? union.variants : [];
    const pythonUnion: TypeReference =
      union.kind === TypeReferenceKind.union && first !== undefined && second !== undefined
        ? { ...union, variants: [{ ...first, excludedTargets: ['python'] }, second] }
        : union;

    expect(write(reader.toWrittenType(pythonUnion)).text).toBe('"field_name"');
  });

  it('blocks on an undeclared required name, never writing a key the TypedDict lacks', () => {
    expect(write(toModelReference('Hidden'))).toEqual({
      text: null,
      leftOut: [],
      blocking: [expect.stringContaining('secret')],
    });
  });

  it('leaves an optional self-reference out, keeping the value (D4), and blocks on a required one', () => {
    expect(write(toModelReference('Node'), null, true)).toEqual({
      text: '{"label": "label"}',
      leftOut: ['parent'],
      blocking: [],
    });
    expect(write(toModelReference('Loop')).text).toBeNull();
    expect(write(toModelReference('Loop')).blocking).toHaveLength(1);
  });

  it('blocks on a value sdk-model cut by recursion, never writing its name (D1-a)', () => {
    const cut: TypeReference = { ...toPrimitive(PrimitiveKind.unknown), isRecursionCut: true };

    expect(write(cut)).toEqual({
      text: null,
      leftOut: [],
      blocking: ['a recursive schema cut where it recurs'],
    });
  });

  it('moves a number into its bounds and pads a string to its minLength', () => {
    expect(write(toPrimitive(PrimitiveKind.integer, null, { minimum: 5, maximum: 50 })).text).toBe(
      '5',
    );
    expect(write(toPrimitive(PrimitiveKind.string, null, { minLength: 12 })).text).toBe(
      '"field_namexx"',
    );
  });
});
