import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { createConfigModule } from '@stainlex/config';
import { DiagnosticCollector, diagnosticCatalogue } from '@stainlex/diagnostics';
import { createOpenapiModule, NodeRemoteDocumentFetcher } from '@stainlex/openapi';
import {
  createSdkModelModule,
  type IConstantTypeReference,
  type IEnumTypeReference,
  type IModelDefinition,
  type IModelTypeReference,
  type IObjectTypeReference,
  type IPrimitiveTypeReference,
  type IPropertyModel,
  type IUnionTypeReference,
  type IUnionVariantModel,
  ModelNamingService,
  PrimitiveKind,
  type TypeReference,
  TypeReferenceKind,
} from '@stainlex/sdk-model';
import { createSourcePositionsModule } from '@stainlex/source-positions';
import { type IUnwritableShape } from '@stainlex/writer-kit';
import { beforeAll, describe, expect, it } from 'vitest';

import { TypePosition } from '../enums/type-position.enum.js';
import type { ITestValueContext } from '../interfaces/i-test-value-context.js';
import type { ITestValueFindings } from '../interfaces/i-test-value-findings.js';
import { ComposedTypeService } from './composed-type.service.js';
import { ScalarCompositionService } from './scalar-composition.service.js';
import { IndexSignatureService } from './index-signature.service.js';
import { LiteralTypeService } from './literal-type.service.js';
import { PatternCharacterService } from './pattern-character.service.js';
import { PatternValueService } from './pattern-value.service.js';
import { ScalarValueService } from './scalar-value.service.js';
import { TestValueService } from './test-value.service.js';
import { TypePositionService } from './type-position.service.js';
import { TypeScriptNamingService } from './typescript-naming.service.js';

const fixtureDirectory = fileURLToPath(
  new URL('../../../../../test/fixtures/acme/m1/', import.meta.url),
);
const typePositionService = new TypePositionService();
const service = new TestValueService(
  new TypeScriptNamingService(new ModelNamingService()),
  new ScalarValueService(
    new LiteralTypeService(),
    new PatternValueService(new PatternCharacterService()),
  ),
  typePositionService,
  new ComposedTypeService(
    typePositionService,
    new IndexSignatureService(),
    new ScalarCompositionService(),
  ),
);

/**
 * Builds the SDK model of the acme M1 buildable fixture through the real pipeline, so the declared
 * `CardStatus` enum model is the one the writer sees.
 */
async function buildContext(): Promise<ITestValueContext> {
  const { yamlSourceService } = createSourcePositionsModule();
  const configModule = createConfigModule(yamlSourceService);
  const openapiModule = createOpenapiModule(yamlSourceService, new NodeRemoteDocumentFetcher(null));
  const { sdkModelBuilderService } = createSdkModelModule(openapiModule, configModule);
  const collector = new DiagnosticCollector(diagnosticCatalogue);
  const configDocument = configModule.configLoaderService.load(
    join(fixtureDirectory, 'stainless.buildable.yml'),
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
        const variant = (type: TypeReference): IUnionVariantModel => ({
          name: 'Variant',
          type,
          discriminatorValue: null,
          deprecation: null,
          reference: null,
          excludedTargets: [],
          namingOverrides: [],
        });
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
          service.renderValue(union([variant(text), variant(refused)]), 'id', {
            ...scalarModels(),
            findings: findings(later),
          }),
        ).toBe("'id'");
        service.renderValue(union([variant(refused), variant(text)]), 'id', {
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
