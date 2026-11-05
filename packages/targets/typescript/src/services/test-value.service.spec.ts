import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { createConfigModule } from '@stainlex/config';
import { DiagnosticCollector, diagnosticCatalogue } from '@stainlex/diagnostics';
import { createOpenapiModule, NodeRemoteDocumentFetcher } from '@stainlex/openapi';
import {
  createSdkModelModule,
  type IArrayTypeReference,
  type IConstantTypeReference,
  type IEnumTypeReference,
  type IModelDefinition,
  type IModelTypeReference,
  type IObjectTypeReference,
  type IPrimitiveTypeReference,
  type IPropertyModel,
  type IUnionTypeReference,
  type IUnionVariantModel,
  type IValueConstraintsModel,
  ModelNamingService,
  PrimitiveKind,
  type TypeReference,
  TypeReferenceKind,
} from '@stainlex/sdk-model';
import { createSourcePositionsModule } from '@stainlex/source-positions';
import { type IUnwritableShape, UnwritableShapeKind } from '@stainlex/writer-kit';
import { beforeAll, describe, expect, it } from 'vitest';

import { noValueConstraints } from '../constants/no-value-constraints.constant.js';
import { TypePosition } from '../enums/type-position.enum.js';
import type { ITestValueParts } from '../interfaces/i-test-value-parts.js';
import type { ITestValueContext } from '../interfaces/i-test-value-context.js';
import type { ITestValueFindings } from '../interfaces/i-test-value-findings.js';
import { ComposedTypeService } from './composed-type.service.js';
import { ScalarCompositionService } from './scalar-composition.service.js';
import { IndexSignatureService } from './index-signature.service.js';
import { LiteralTypeService } from './literal-type.service.js';
import { PatternCharacterService } from './pattern-character.service.js';
import { PatternValueService } from './pattern-value.service.js';
import { ScalarValueService } from './scalar-value.service.js';
import { TestValueFindingService } from './test-value-finding.service.js';
import { TestValueObjectService } from './test-value-object.service.js';
import { TestValueService } from './test-value.service.js';
import { TypePositionService } from './type-position.service.js';
import { TypeScriptNamingService } from './typescript-naming.service.js';

const fixtureDirectory = fileURLToPath(
  new URL('../../../../../test/fixtures/acme/m1/', import.meta.url),
);
const typePositionService = new TypePositionService();
const composedTypeService = new ComposedTypeService(
  typePositionService,
  new IndexSignatureService(),
  new ScalarCompositionService(),
);
const parts: ITestValueParts = {
  typeScriptNamingService: new TypeScriptNamingService(new ModelNamingService()),
  scalarValueService: new ScalarValueService(
    new LiteralTypeService(),
    new PatternValueService(new PatternCharacterService()),
  ),
  typePositionService,
  composedTypeService,
  testValueFindingService: new TestValueFindingService(),
};
const service = new TestValueService(parts, new TestValueObjectService(parts));

/**
 * Builds the SDK model of the acme M1 fixture through the real pipeline, so the declared
 * `CardStatus` enum model is the one the writer sees.
 */
async function buildContext(): Promise<ITestValueContext> {
  const { yamlSourceService } = createSourcePositionsModule();
  const configModule = createConfigModule(yamlSourceService);
  const openapiModule = createOpenapiModule(yamlSourceService, new NodeRemoteDocumentFetcher(null));
  const { sdkModelBuilderService } = createSdkModelModule(openapiModule, configModule);
  const collector = new DiagnosticCollector(diagnosticCatalogue);
  const configDocument = configModule.configLoaderService.load(
    join(fixtureDirectory, 'stainless.yml'),
    collector,
  );
  const config = configModule.configValidationService.validate(configDocument, collector);
  const spec = await openapiModule.specLoaderService.load(
    {
      specPaths: [join(fixtureDirectory, 'openapi/models.yaml')],
      allowRemoteRefs: false,
      readPaths: [],
      transforms: [],
      configPositions: null,
    },
    collector,
  );
  if (config === null || spec === null) {
    throw new Error('the acme M1 fixture did not load');
  }
  const model = sdkModelBuilderService.build(
    {
      spec,
      configDocument,
      config,
      editions: configModule.editionService.resolve(config, collector, configDocument.positions),
      extensionScanTargets: { enabledTargets: [], generatedTargets: [] },
      reservedTypeNames: [],
    },
    collector,
  );
  return {
    includesOptional: true,
    model,
    typeScope: typePositionService.buildScope(TypePosition.request, model.models),
    modelsInProgress: [],
    findings: null,
  };
}

const text: IPrimitiveTypeReference = {
  kind: TypeReferenceKind.primitive,
  primitive: PrimitiveKind.string,
  format: null,
  constraints: null,
  isNullable: false,
};
/** A property's pointer and carried extensions, when neither matters to the test. */
const carriedNone = {
  specPointer: '',
  paginationPurpose: null,
  excludedTargets: [],
  deprecation: null,
  terraform: null,
};

/** A union variant of a type, when nothing else about the variant matters to the test. */
const unionVariant = (type: TypeReference): IUnionVariantModel => ({
  name: 'Variant',
  type,
  discriminatorValue: null,
  deprecation: null,
  reference: null,
  excludedTargets: [],
  namingOverrides: [],
});

/** A union of the given types, none discriminated, when nothing else about it matters to the test. */
const unionOf = (...types: TypeReference[]): IUnionTypeReference => ({
  kind: TypeReferenceKind.union,
  variants: types.map(unionVariant),
  discriminatorProperty: null,
  isNullable: false,
  namingOverrides: [],
});

const roleEnum: IEnumTypeReference = {
  kind: TypeReferenceKind.enum,
  primitive: PrimitiveKind.string,
  members: ['user', 'assistant'].map((value) => ({
    value,
    name: null,
    description: null,
    deprecation: null,
  })),
  isNullable: true,
  isNominal: false,
  namingOverrides: [],
};

describe('TestValueService', () => {
  let context: ITestValueContext;

  beforeAll(async () => {
    context = await buildContext();
  });

  it("the test value of a role enum is 'user', its first non-null member, even when nullable", () => {
    expect(service.renderValue(roleEnum, 'role', context)).toBe("'user'");
  });

  it('an enum of numbers gives its first number, and the test value of a constant is its own value', () => {
    const numbers: IEnumTypeReference = {
      ...roleEnum,
      primitive: PrimitiveKind.integer,
      members: [7, 9].map((value) => ({ value, name: null, description: null, deprecation: null })),
    };
    const constant: IConstantTypeReference = {
      kind: TypeReferenceKind.constant,
      value: 'model',
      isNullable: false,
      isNominal: false,
      isAutoFilled: false,
    };

    expect(service.renderValue(numbers, 'level', context)).toBe('7');
    expect(service.renderValue(constant, 'type', context)).toBe("'model'");
  });

  it("a reference to a declared enum model gives the enum's first member, not an object", () => {
    expect(
      service.renderValue(
        {
          kind: TypeReferenceKind.model,
          name: 'CardStatus',
          isNullable: false,
          isEmptyObject: false,
        },
        'status',
        context,
      ),
    ).toBe("'active'");
  });

  it('the union test value is the first variant with its discriminator set', () => {
    const kindEnum: IEnumTypeReference = {
      ...roleEnum,
      isNullable: false,
      members: ['text', 'image'].map((value) => ({
        value,
        name: null,
        description: null,
        deprecation: null,
      })),
    };
    const variant = (name: string, discriminatorValue: string): IUnionVariantModel => ({
      name,
      discriminatorValue,
      reference: null,
      deprecation: null,
      excludedTargets: [],
      type: {
        kind: TypeReferenceKind.object,
        properties: [
          {
            wireName: 'kind',
            type: kindEnum,
            isRequired: false,
            description: null,
            ...carriedNone,
          },
          { wireName: 'body', type: text, isRequired: true, description: null, ...carriedNone },
        ],
        additionalProperties: null,
        composedModels: [],
        unmergedTypes: [],
        isEmptyObject: false,
        nestedName: null,
        isNullable: false,
        namingOverrides: [],
        hasArraySuffix: false,
      },
      namingOverrides: [],
    });
    const union: IUnionTypeReference = {
      kind: TypeReferenceKind.union,
      variants: [variant('Image', 'image'), variant('Text', 'text')],
      discriminatorProperty: 'kind',
      isNullable: false,
      namingOverrides: [],
    };

    expect(service.renderValue(union, 'block', { ...context, includesOptional: false })).toBe(
      "{ kind: 'image', body: 'body' }",
    );
  });

  it('the union test value skips a variant with no value of its own', () => {
    const union: IUnionTypeReference = {
      kind: TypeReferenceKind.union,
      variants: [
        {
          name: 'Self',
          type: {
            kind: TypeReferenceKind.model,
            name: 'Node',
            isNullable: false,
            isEmptyObject: false,
          },
          discriminatorValue: null,
          deprecation: null,
          reference: null,
          excludedTargets: [],
          namingOverrides: [],
        },
        {
          name: 'Text',
          type: text,
          discriminatorValue: null,
          deprecation: null,
          reference: null,
          excludedTargets: [],
          namingOverrides: [],
        },
      ],
      discriminatorProperty: null,
      isNullable: false,
      namingOverrides: [],
    };

    expect(service.renderValue(union, 'node', { ...context, modelsInProgress: ['Node'] })).toBe(
      "'node'",
    );
    expect(service.renderValue({ ...union, variants: [] }, 'node', context)).toBeNull();
  });

  describe('a composition', () => {
    const property = (wireName: string, isRequired: boolean): IPropertyModel => ({
      wireName,
      type: text,
      isRequired,
      description: null,
      ...carriedNone,
    });
    const base = (): ITestValueContext => {
      const [template] = context.model.models;
      if (template === undefined) {
        throw new Error('the acme M1 fixture declares no model');
      }
      const models = [
        {
          ...template,
          name: 'Base',
          aliasOf: null,
          nonObjectType: null,
          composedModels: [],
          unmergedTypes: [],
          properties: [property('name', true), property('nickname', false)],
        },
      ];
      return {
        ...context,
        model: { ...context.model, models },
        typeScope: typePositionService.buildScope(TypePosition.request, models),
      };
    };
    const composedObject = (overrides: Partial<IObjectTypeReference>): IObjectTypeReference => ({
      kind: TypeReferenceKind.object,
      properties: [property('id', true)],
      additionalProperties: null,
      composedModels: [
        { kind: TypeReferenceKind.model, name: 'Base', isNullable: false, isEmptyObject: false },
      ],
      unmergedTypes: [],
      isEmptyObject: false,
      nestedName: null,
      isNullable: false,
      namingOverrides: [],
      hasArraySuffix: false,
      ...overrides,
    });

    it("has every part's required fields, and the optional ones only when the test fills them", () => {
      const composed = composedObject({});

      expect(service.renderValue(composed, 'account', { ...base(), includesOptional: false })).toBe(
        "{ name: 'name', id: 'id' }",
      );
      expect(service.renderValue(composed, 'account', { ...base(), includesOptional: true })).toBe(
        "{ name: 'name', nickname: 'nickname', id: 'id' }",
      );
    });

    it('writes a key once when the object and a composed model both declare it', () => {
      const composed = composedObject({ properties: [property('name', true)] });

      expect(service.renderValue(composed, 'account', { ...base(), includesOptional: false })).toBe(
        "{ name: 'name' }",
      );
    });

    it('spreads the first variant of a union no object can merge', () => {
      const variant = composedObject({ properties: [property('body', true)], composedModels: [] });
      const union: IUnionTypeReference = {
        kind: TypeReferenceKind.union,
        variants: [
          {
            name: 'Body',
            type: variant,
            discriminatorValue: null,
            deprecation: null,
            reference: null,
            excludedTargets: [],
            namingOverrides: [],
          },
        ],
        discriminatorProperty: null,
        isNullable: false,
        namingOverrides: [],
      };
      const composed = composedObject({ composedModels: [], unmergedTypes: [union] });

      expect(service.renderValue(composed, 'account', { ...base(), includesOptional: false })).toBe(
        "{ ...{ body: 'body' }, id: 'id' }",
      );
    });

    describe('of scalars only', () => {
      const emptyObjectType = composedObject({
        properties: [],
        composedModels: [],
        isEmptyObject: true,
      });
      const scalarModels = (): ITestValueContext => {
        const { model, ...rest } = base();
        const [template] = model.models;
        if (template === undefined) {
          throw new Error('the acme M1 fixture declares no model');
        }
        const declared = (name: string, nonObjectType: TypeReference | null): IModelDefinition => ({
          ...template,
          name,
          aliasOf: null,
          nonObjectType,
          composedModels: [],
          unmergedTypes: [],
          properties: [],
        });
        const models = [
          declared('Uuid', text),
          declared('Kind', roleEnum),
          declared('Empty', emptyObjectType),
          { ...declared('Slug', null), unmergedTypes: [text] },
        ];
        return {
          ...rest,
          model: { ...model, models },
          typeScope: typePositionService.buildScope(TypePosition.request, models),
        };
      };
      const modelRef = (name: string): IModelTypeReference => ({
        kind: TypeReferenceKind.model,
        name,
        isNullable: false,
        isEmptyObject: false,
      });
      const scalarComposition = (
        composedModels: IModelTypeReference[],
        unmergedTypes: TypeReference[],
      ): IObjectTypeReference => composedObject({ properties: [], composedModels, unmergedTypes });

      it('is a string for an inline string and a model of a string', () => {
        const composed = scalarComposition([modelRef('Uuid')], [text]);

        expect(service.renderValue(composed, 'zone', scalarModels())).toBe("'zone'");
      });

      it('is a string for two models of a string, one through a composition', () => {
        const composed = scalarComposition([modelRef('Uuid'), modelRef('Slug')], []);

        expect(service.renderValue(composed, 'pair', scalarModels())).toBe("'pair'");
      });

      it('is the first enum member for a string and an enum, in either order', () => {
        const inlineEnum = scalarComposition([], [text, roleEnum]);
        const modelEnum = scalarComposition([modelRef('Kind'), modelRef('Uuid')], []);

        expect(service.renderValue(inlineEnum, 'role', scalarModels())).toBe("'user'");
        expect(service.renderValue(modelEnum, 'role', scalarModels())).toBe("'user'");
      });

      it('is the string for a string and a model that is a bare empty object', () => {
        const composed = scalarComposition([modelRef('Empty')], [text]);

        expect(service.renderValue(composed, 'zone', scalarModels())).toBe("'zone'");
      });

      it('inspects only the union variant the test value uses: a later refused variant is not recorded', () => {
        const refused = scalarComposition(
          [],
          [text, { ...text, primitive: PrimitiveKind.integer }],
        );
        const union = (variants: IUnionVariantModel[]): IUnionTypeReference => ({
          kind: TypeReferenceKind.union,
          variants,
          discriminatorProperty: null,
          isNullable: false,
          namingOverrides: [],
        });
        const findings = (shapes: IUnwritableShape[]): ITestValueFindings => ({
          shapes,
          subject: 'parameter id of method rules.get',
          specPointer: '/paths/x',
        });
        const later: IUnwritableShape[] = [];
        const first: IUnwritableShape[] = [];

        expect(
          service.renderValue(union([unionVariant(text), unionVariant(refused)]), 'id', {
            ...scalarModels(),
            findings: findings(later),
          }),
        ).toBe("'id'");
        service.renderValue(union([unionVariant(refused), unionVariant(text)]), 'id', {
          ...scalarModels(),
          findings: findings(first),
        });

        expect(later).toEqual([]);
        expect(first).toHaveLength(1);
      });

      it('is the one member two enums share, and refuses two enums that share none', () => {
        const members = (values: string[]): IEnumTypeReference => ({
          ...roleEnum,
          members: values.map((value) => ({
            value,
            name: null,
            description: null,
            deprecation: null,
          })),
        });
        const overlapping = scalarComposition([], [members(['a', 'b']), members(['b', 'c'])]);
        const disjoint = scalarComposition([], [members(['a']), members(['b'])]);

        expect(service.renderValue(overlapping, 'role', scalarModels())).toBe("'b'");
        expect(() => service.renderValue(disjoint, 'role', scalarModels())).toThrow(
          /its enums and constants share no value/,
        );
      });
    });

    it("lists a params object's composed entries without the keys the object declares itself", () => {
      const models = [
        {
          kind: TypeReferenceKind.model,
          name: 'Base',
          isNullable: false,
          isEmptyObject: false,
        } as const,
      ];

      expect(
        service.renderComposedEntries(models, ['name'], { ...base(), includesOptional: true }),
      ).toEqual(["nickname: 'nickname'"]);
    });
  });

  it('refuses an enum with no member rather than leaving its property out', () => {
    expect(() => service.renderValue({ ...roleEnum, members: [] }, 'role', context)).toThrow(
      /an enum of string yet: it has no member to use as a test value/,
    );
  });
});

describe('TestValueService with the schema’s formats, bounds, lengths and items (F35, D41)', () => {
  let context: ITestValueContext;

  beforeAll(async () => {
    context = await buildContext();
  });

  const constrained = (
    primitive: PrimitiveKind,
    format: string | null,
    constraints: Partial<IValueConstraintsModel>,
  ): IPrimitiveTypeReference => ({
    ...text,
    primitive,
    format,
    constraints: { ...noValueConstraints, ...constraints },
  });
  const listOf = (
    items: TypeReference,
    minItems: number | null,
    maxItems: number | null,
  ): IArrayTypeReference => ({
    kind: TypeReferenceKind.array,
    items,
    minItems,
    maxItems,
    isNullable: false,
    namingOverrides: [],
  });

  it('gives a limit with minimum 1 the value 1, and a uuid, an email and a date-time their values', () => {
    expect(
      service.renderValue(
        constrained(PrimitiveKind.integer, null, { minimum: 1 }),
        'limit',
        context,
      ),
    ).toBe('1');
    expect(service.renderValue(constrained(PrimitiveKind.string, 'uuid', {}), 'id', context)).toBe(
      "'00000000-0000-4000-8000-000000000000'",
    );
    expect(service.renderValue(constrained(PrimitiveKind.string, 'email', {}), 'to', context)).toBe(
      "'user@example.com'",
    );
    expect(
      service.renderValue(constrained(PrimitiveKind.string, 'date-time', {}), 'at', context),
    ).toBe("'2024-01-01T00:00:00Z'");
  });

  it('gives a list of max(minItems, 1) items cut to maxItems, and none for maxItems 0', () => {
    expect(service.renderValue(listOf(text, 2, null), 'tags', context)).toBe("['tags', 'tags']");
    expect(service.renderValue(listOf(text, null, null), 'tags', context)).toBe("['tags']");
    expect(service.renderValue(listOf(text, null, 0), 'tags', context)).toBe('[]');
  });

  it('gives a list item its own constraints', () => {
    const codes = listOf(
      constrained(PrimitiveKind.string, null, { pattern: '^[A-Z]{3}$' }),
      2,
      null,
    );

    expect(service.renderValue(codes, 'codes', context)).toBe("['AAA', 'AAA']");
  });

  it('records a pattern with no value as a testValue shape at the spec pointer, and leaves it out', () => {
    const shapes: IUnwritableShape[] = [];
    const findings: ITestValueFindings = {
      shapes,
      subject: 'parameter code of method items.list',
      specPointer: '/paths/~1items/get/parameters/0',
    };
    const backReference = constrained(PrimitiveKind.string, null, { pattern: '^(a)\\1$' });

    expect(service.renderValue(backReference, 'code', { ...context, findings })).toBeNull();
    expect(shapes).toEqual([
      {
        kind: UnwritableShapeKind.testValue,
        specPointer: '/paths/~1items/get/parameters/0',
        configKeyPath: null,
        owner: 'F35 (M2)',
        description:
          'parameter code of method items.list: code is a string whose pattern ^(a)\\1$ holds a lookaround, a back-reference, a Unicode property, or lengths the generator cannot reach, so no test value satisfies the spec',
      },
    ]);
  });

  it('throws for a pattern with no value when a test is being written, never writing a failing value', () => {
    const backReference = constrained(PrimitiveKind.string, null, { pattern: '^(a)\\1$' });

    expect(() => service.renderValue(backReference, 'code', context)).toThrow(
      /a test value for code yet: a string whose pattern .* the unwritable-shape finder refuses this before a test is written/,
    );
  });

  it('applies the format and lengths to the value of a composition of scalars', () => {
    const composed: IObjectTypeReference = {
      kind: TypeReferenceKind.object,
      properties: [],
      additionalProperties: null,
      composedModels: [],
      unmergedTypes: [
        constrained(PrimitiveKind.string, 'email', {}),
        constrained(PrimitiveKind.string, null, { maxLength: 20 }),
      ],
      isEmptyObject: false,
      nestedName: null,
      isNullable: false,
      namingOverrides: [],
      hasArraySuffix: false,
    };

    expect(service.renderValue(composed, 'contact', context)).toBe("'user@example.com'");
  });

  describe('refuses a list no value can satisfy (T44-a, T44-b)', () => {
    const findingsAt = (shapes: IUnwritableShape[]): ITestValueFindings => ({
      shapes,
      subject: 'parameter tags of method items.list',
      specPointer: '/paths/~1items/get/parameters/0',
    });
    const valueless: IUnionTypeReference = {
      kind: TypeReferenceKind.union,
      variants: [],
      discriminatorProperty: null,
      isNullable: false,
      namingOverrides: [],
    };
    const refused = (description: string): IUnwritableShape => ({
      kind: UnwritableShapeKind.testValue,
      specPointer: '/paths/~1items/get/parameters/0',
      configKeyPath: null,
      owner: 'F35 (M2)',
      description: `parameter tags of method items.list: ${description}, so no test value satisfies the spec`,
    });

    it('records a list that needs items but whose item has no finite value, and leaves the list out', () => {
      const shapes: IUnwritableShape[] = [];

      expect(
        service.renderValue(listOf(valueless, 1, null), 'tags', {
          ...context,
          findings: findingsAt(shapes),
        }),
      ).toBeNull();
      expect(shapes).toEqual([
        refused('tags is a list of at least 1 items whose item has no finite value'),
      ]);
    });

    it('writes an empty list when the item has no value and the list may be empty', () => {
      const shapes: IUnwritableShape[] = [];

      expect(
        service.renderValue(listOf(valueless, null, null), 'tags', {
          ...context,
          findings: findingsAt(shapes),
        }),
      ).toBe('[]');
      expect(shapes).toEqual([]);
    });

    it('records the item’s own finding once, not a second one for the list', () => {
      const shapes: IUnwritableShape[] = [];
      const backReference = constrained(PrimitiveKind.string, null, { pattern: '^(a)\\1$' });

      service.renderValue(listOf(backReference, 2, null), 'tags', {
        ...context,
        findings: findingsAt(shapes),
      });

      expect(shapes).toHaveLength(1);
      expect(shapes[0]?.description).toContain('tags is a string whose pattern');
    });

    it('throws for such a list when a test is being written', () => {
      expect(() => service.renderValue(listOf(valueless, 1, null), 'tags', context)).toThrow(
        /a test value for tags yet: a list of at least 1 items whose item has no finite value; the unwritable-shape finder refuses this/,
      );
    });

    it('records minItems above maxItems, and throws when a test is being written', () => {
      const shapes: IUnwritableShape[] = [];

      expect(
        service.renderValue(listOf(text, 3, 2), 'tags', {
          ...context,
          findings: findingsAt(shapes),
        }),
      ).toBeNull();
      expect(shapes).toEqual([refused('tags is a list of at least 3 items and at most 2')]);
      expect(() => service.renderValue(listOf(text, 3, 2), 'tags', context)).toThrow(
        /a test value for tags yet: a list of at least 3 items and at most 2; the unwritable-shape finder refuses this/,
      );
    });
  });

  it('takes integer when a composition of scalars has an integer and a number part', () => {
    const composed: IObjectTypeReference = {
      kind: TypeReferenceKind.object,
      properties: [],
      additionalProperties: null,
      composedModels: [],
      unmergedTypes: [
        constrained(PrimitiveKind.number, null, { minimum: 0.5 }),
        constrained(PrimitiveKind.integer, null, {}),
      ],
      isEmptyObject: false,
      nestedName: null,
      isNullable: false,
      namingOverrides: [],
      hasArraySuffix: false,
    };

    expect(service.renderValue(composed, 'count', context)).toBe('1');
  });
});

describe('TestValueService: required values with no finite value (T44)', () => {
  let context: ITestValueContext;

  beforeAll(async () => {
    context = await buildContext();
  });

  it('records a required non-nullable self-reference as a testValue shape rather than dropping it (T44)', () => {
    const shapes: IUnwritableShape[] = [];
    const findings: ITestValueFindings = {
      shapes,
      subject: 'model Node',
      specPointer: '/components/schemas/Node',
    };
    const node: IObjectTypeReference = {
      kind: TypeReferenceKind.object,
      properties: [
        {
          wireName: 'parent',
          type: {
            kind: TypeReferenceKind.model,
            name: 'Node',
            isNullable: false,
            isEmptyObject: false,
          },
          isRequired: true,
          description: null,
          ...carriedNone,
        },
        {
          wireName: 'next',
          type: {
            kind: TypeReferenceKind.model,
            name: 'Node',
            isNullable: true,
            isEmptyObject: false,
          },
          isRequired: true,
          description: null,
          ...carriedNone,
        },
      ],
      additionalProperties: null,
      composedModels: [],
      unmergedTypes: [],
      isEmptyObject: false,
      nestedName: null,
      isNullable: false,
      namingOverrides: [],
      hasArraySuffix: false,
    };
    const inside = { ...context, findings, modelsInProgress: ['Node'] };

    expect(service.renderValue(node, 'node', inside)).toBe('{ next: null }');
    expect(shapes).toEqual([
      {
        kind: UnwritableShapeKind.testValue,
        specPointer: '/components/schemas/Node',
        configKeyPath: null,
        owner: 'F35 (M2)',
        description:
          'model Node: parent is a required value with no finite value, such as a model that contains itself, so no test value satisfies the spec',
      },
    ]);
    expect(() =>
      service.renderValue(node, 'node', { ...context, modelsInProgress: ['Node'] }),
    ).toThrow(/a test value for parent yet/);
  });

  it('skips a union variant that needs a model already being filled, for the next variant, and records nothing (T10)', () => {
    const shapes: IUnwritableShape[] = [];
    const findings: ITestValueFindings = { shapes, subject: 'model Node', specPointer: null };
    const group: IObjectTypeReference = {
      kind: TypeReferenceKind.object,
      properties: [
        {
          wireName: 'parent',
          type: {
            kind: TypeReferenceKind.model,
            name: 'Node',
            isNullable: false,
            isEmptyObject: false,
          },
          isRequired: true,
          description: null,
          ...carriedNone,
        },
      ],
      additionalProperties: null,
      composedModels: [],
      unmergedTypes: [],
      isEmptyObject: false,
      nestedName: null,
      isNullable: false,
      namingOverrides: [],
      hasArraySuffix: false,
    };
    const union = unionOf(group, text);
    const inside = { ...context, modelsInProgress: ['Node'] };

    expect(service.renderValue(union, 'leaf', { ...inside, findings })).toBe("'leaf'");
    expect(shapes).toEqual([]);
    expect(service.renderValue(union, 'leaf', inside)).toBe("'leaf'");
    expect(
      service.renderValue({ ...union, variants: [unionVariant(group)] }, 'leaf', {
        ...inside,
        findings,
      }),
    ).toBe('{}');
    expect(shapes).toHaveLength(1);
  });

  it('skips a union variant on any testValue refusal, not only recursion, and records nothing (T10)', () => {
    const shapes: IUnwritableShape[] = [];
    const findings: ITestValueFindings = { shapes, subject: 'parameter id', specPointer: null };
    const lookahead = { ...text, constraints: { ...noValueConstraints, pattern: '(?=a)b' } };
    const union = unionOf(lookahead, { ...text, primitive: PrimitiveKind.integer });

    expect(service.renderValue(union, 'id', { ...context, findings })).toBe('0');
    expect(shapes).toEqual([]);
    expect(service.renderValue(union, 'id', context)).toBe('0');
  });
});
