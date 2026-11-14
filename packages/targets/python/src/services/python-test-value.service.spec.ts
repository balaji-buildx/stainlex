import {
  type IModelDefinition,
  type IParameterModel,
  type IPrimitiveTypeReference,
  type IValueConstraintsModel,
  ModelNamingService,
  PrimitiveKind,
  type TypeReference,
  TypeReferenceKind,
} from '@stainlex/sdk-model';
import { beforeAll, describe, expect, it } from 'vitest';

import { buildFixtureModel } from '../../test/fixture-model.js';
import type { IPythonTestValueContext } from '../interfaces/i-python-test-value-context.js';
import {
  buildAliasModels,
  skeletonFixtureDirectory,
  toModelReference,
} from './python-fixture.spec-support.js';
import { PythonNamingService } from './python-naming.service.js';
import { PythonScalarValueService } from './python-scalar-value.service.js';
import { PythonTestExampleService } from './python-test-example.service.js';
import { PythonTestValueService } from './python-test-value.service.js';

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

describe('PythonTestValueService (M5a task 421)', () => {
  let service: PythonTestValueService;
  let context: IPythonTestValueContext;
  let card: IModelDefinition;

  beforeAll(async () => {
    const model = await buildFixtureModel(skeletonFixtureDirectory, ['python']);
    const [template] = model.models;
    const [property] = template?.properties ?? [];
    if (template === undefined || property === undefined) {
      throw new Error('client-core declares Card, with a property');
    }
    card = template;
    const selfHolding: IModelDefinition = {
      ...card,
      name: 'Node',
      properties: [
        { ...property, wireName: 'child', isRequired: true, type: toModelReference('Node') },
      ],
    };
    const pythonScalarValueService = new PythonScalarValueService();
    service = new PythonTestValueService(
      new PythonNamingService(new ModelNamingService()),
      pythonScalarValueService,
      new PythonTestExampleService(pythonScalarValueService),
    );
    const triangle: IModelDefinition = {
      ...card,
      name: 'Triangle',
      properties: [{ ...property, wireName: 'kind', isRequired: false }],
    };
    const constrained: IModelDefinition = {
      ...card,
      name: 'Constrained',
      objectConstraints: {
        minProperties: 1,
        maxProperties: null,
        undeclaredRequired: ['secret'],
        requiredAlternatives: [],
        forbiddenSets: [],
        composedRequired: [],
      },
    };
    context = {
      modelsByName: new Map(
        [card, selfHolding, triangle, constrained, ...buildAliasModels(card)].map((definition) => [
          definition.name,
          definition,
        ]),
      ),
      isAllParams: false,
      enteredModels: [],
      refusals: [],
      discriminator: null,
    };
  });

  const render = (type: TypeReference, example: string | number | null = null): string | null =>
    service.renderValue(type, 'field_name', example, { ...context, refusals: [] });

  /** The refusals a value records (ON-67), and the value, which is `null` when any is recorded. */
  const refuse = (
    type: TypeReference,
    example: IParameterModel['example'] = null,
  ): [string | null, string[]] => {
    const refusals: string[] = [];
    return [service.renderValue(type, 'field_name', example, { ...context, refusals }), refusals];
  };

  it('fills a model with its required properties, and every property for all params', () => {
    expect(render(toModelReference('Card'))).toBe('{"id": "id"}');
    expect(
      service.renderValue(toModelReference('Card'), 'card', null, {
        ...context,
        isAllParams: true,
      }),
    ).toBe('{"id": "id", "name": "name"}');
  });

  it('takes an enum alias first member, a union first variant and a constant value', () => {
    expect(render(toModelReference('Status'))).toBe('"open"');
    expect(render(toModelReference('Shape'))).toBe('{"kind": "circle"}');
    expect(render(toModelReference('Drawing'))).toBe('{"shape": {"kind": "circle"}}');
  });

  it('refuses a required property cut by recursion, never dropping it (ON-67)', () => {
    const [value, refusals] = refuse(toModelReference('Node'));

    expect(value).toBeNull();
    expect(refusals).toEqual([
      'Node: a model that holds itself, cut by recursion',
      'child: a property with no value',
    ]);
  });

  it('refuses a value sdk-model cut by recursion, never writing its name (D1-a, ON-67)', () => {
    const cut: TypeReference = {
      ...toPrimitive(PrimitiveKind.unknown),
      isRecursionCut: true,
    };

    expect(refuse(cut)).toEqual([null, ['field_name: a value cut by recursion (D1-a)']]);
  });

  it('writes a discriminated variant with its discriminator value, never a derived one', () => {
    const shapes = (discriminatorValue: string | null): TypeReference => ({
      kind: TypeReferenceKind.union,
      variants: [
        {
          name: 'Triangle',
          type: toModelReference('Triangle'),
          discriminatorValue,
          reference: null,
          deprecation: null,
          excludedTargets: [],
          namingOverrides: [],
        },
      ],
      discriminatorProperty: 'kind',
      isExclusive: true,
      isNullable: false,
      namingOverrides: [],
    });

    expect(refuse(shapes('triangle'))).toEqual(['{"kind": "triangle"}', []]);
    expect(refuse(shapes(null))).toEqual([
      null,
      ['field_name: a discriminated variant with no discriminator value'],
    ]);
  });

  it('refuses an object with object constraints, naming them (ON-67, carried to task 474)', () => {
    expect(refuse(toModelReference('Constrained'))).toEqual([
      null,
      ['an object with object constraints (undeclared required properties, a property count)'],
    ]);
  });

  it('refuses a patterned example and a list example outside its item counts (ON-67)', () => {
    const patterned = toPrimitive(PrimitiveKind.string, null, { pattern: '^[a-z]+$' });
    const list: TypeReference = {
      kind: TypeReferenceKind.array,
      items: toPrimitive(PrimitiveKind.string),
      minItems: 2,
      maxItems: null,
      isNullable: false,
      namingOverrides: [],
    };

    expect(refuse(patterned, 'ACTIVE')).toEqual([null, ['field_name: an example of a pattern']]);
    expect(refuse(list, ['only'])).toEqual([
      null,
      ['field_name: a list example the schema refuses'],
    ]);
    expect(refuse(list, ['a', 'b'])).toEqual(['["a", "b"]', []]);
  });

  it('refuses a string with a pattern (ON-67)', () => {
    expect(refuse(toPrimitive(PrimitiveKind.string, null, { pattern: '^[a-z]+$' }))).toEqual([
      null,
      ['field_name: a pattern'],
    ]);
  });

  it('refuses the byte format (ON-67)', () => {
    expect(refuse(toPrimitive(PrimitiveKind.string, 'byte'))).toEqual([
      null,
      ['field_name: the byte format'],
    ]);
  });

  it('refuses an exclusive oneOf of several variants, and keeps an anyOf (ON-67)', () => {
    const union = (isExclusive: boolean): TypeReference => ({
      kind: TypeReferenceKind.union,
      variants: [toPrimitive(PrimitiveKind.string), toPrimitive(PrimitiveKind.integer)].map(
        (type, index) => ({
          name: `variant_${index}`,
          type,
          discriminatorValue: null,
          reference: null,
          deprecation: null,
          excludedTargets: [],
          namingOverrides: [],
        }),
      ),
      discriminatorProperty: null,
      isExclusive,
      isNullable: false,
      namingOverrides: [],
    });

    expect(refuse(union(true))).toEqual([
      null,
      ['field_name: a oneOf, which needs oneOf exclusivity'],
    ]);
    expect(refuse(union(false))).toEqual(['"field_name"', []]);
  });

  it('refuses an object example, which needs object-example validation (ON-67)', () => {
    expect(refuse(toModelReference('Card'), { id: 'card_1' })).toEqual([
      null,
      ['field_name: an object example, which needs object-example validation'],
    ]);
  });

  it('writes a format value, pads to minLength and cuts to maxLength', () => {
    expect(render(toPrimitive(PrimitiveKind.string, 'date-time'))).toBe('"2024-01-01T00:00:00Z"');
    expect(render(toPrimitive(PrimitiveKind.string, null, { minLength: 12 }))).toBe(
      '"field_namexx"',
    );
    expect(render(toPrimitive(PrimitiveKind.string, null, { maxLength: 3 }))).toBe('"fie"');
    expect(render(toPrimitive(PrimitiveKind.string, 'uuid', { maxLength: 3 }))).toBeNull();
  });

  it('moves a number into its bounds, an exclusive bound stepped past', () => {
    expect(render(toPrimitive(PrimitiveKind.integer, null, { minimum: 5, maximum: 50 }))).toBe('5');
    expect(render(toPrimitive(PrimitiveKind.integer, null, { maximum: -1 }))).toBe('-1');
    expect(
      render(toPrimitive(PrimitiveKind.integer, null, { minimum: 0, isMinimumExclusive: true })),
    ).toBe('1');
    expect(
      render(toPrimitive(PrimitiveKind.number, null, { minimum: 0, isMinimumExclusive: true })),
    ).toBe('0.5');
    expect(render(toPrimitive(PrimitiveKind.integer, null, { minimum: 3, maximum: 2 }))).toBeNull();
  });

  it('gives a list max(1, minItems) items, and none under maxItems 0', () => {
    const items = toPrimitive(PrimitiveKind.string);
    const list = (minItems: number | null, maxItems: number | null): TypeReference => ({
      kind: TypeReferenceKind.array,
      items,
      minItems,
      maxItems,
      isNullable: false,
      namingOverrides: [],
    });

    expect(render(list(null, null))).toBe('["field_name"]');
    expect(render(list(2, null))).toBe('["field_name", "field_name"]');
    expect(render(list(null, 0))).toBe('[]');
  });

  it('takes an example of the kind and within the bounds, and refuses any other (ON-67)', () => {
    const bounded = toPrimitive(PrimitiveKind.integer, null, { minimum: 5 });

    expect(render(bounded, 7)).toBe('7');
    expect(refuse(bounded, 1)).toEqual([null, ['field_name: an example the schema refuses']]);
    expect(refuse(toPrimitive(PrimitiveKind.string), 3)).toEqual([
      null,
      ['field_name: an example the schema refuses'],
    ]);
  });

  it('writes True for a boolean and the example file for a file', () => {
    expect(render(toPrimitive(PrimitiveKind.boolean))).toBe('True');
    expect(render(toPrimitive(PrimitiveKind.file))).toBe('b"Example data"');
  });
});
