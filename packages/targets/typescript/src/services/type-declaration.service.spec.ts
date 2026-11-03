import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { createConfigModule } from '@stainlex/config';
import { DiagnosticCollector, diagnosticCatalogue } from '@stainlex/diagnostics';
import { createOpenapiModule, NodeRemoteDocumentFetcher } from '@stainlex/openapi';
import {
  createSdkModelModule,
  HttpMethod,
  ModelNamingService,
  type IEnumTypeReference,
  type IModelDefinition,
  type IObjectTypeReference,
  type IPrimitiveTypeReference,
  type IPropertyModel,
  type ISdkModel,
  ParameterLocation,
  PrimitiveKind,
  type TypeReference,
  TypeReferenceKind,
} from '@stainlex/sdk-model';
import { createSourcePositionsModule } from '@stainlex/source-positions';
import { UnwritableShapeKind } from '@stainlex/writer-kit';
import { describe, expect, it } from 'vitest';

import { TypePosition } from '../enums/type-position.enum.js';
import { TypeScriptDeclarationKind } from '../enums/typescript-declaration-kind.enum.js';
import { createTypescriptModule } from '../typescript.module.js';
import { ComposedTypeService } from './composed-type.service.js';
import { ScalarCompositionService } from './scalar-composition.service.js';
import { IndexSignatureService } from './index-signature.service.js';
import { LiteralTypeService } from './literal-type.service.js';
import { NestedTypeDeclarationService } from './nested-type-declaration.service.js';
import { MethodShapeService } from './method-shape.service.js';
import { SourceFileRendererService } from './source-file-renderer.service.js';
import { TypeDeclarationService } from './type-declaration.service.js';
import { TypePositionService } from './type-position.service.js';
import { TypeScriptNamingService } from './typescript-naming.service.js';
import { TypeShapeService } from './type-shape.service.js';
import { requireShape } from './unwritable-shape.spec-support.js';

const fixtureDirectory = fileURLToPath(
  new URL('../../../../../test/fixtures/sdk-model/shapes/', import.meta.url),
);
const context = { generatorVersion: '0.0.0-test' };
const typeScriptNamingService = new TypeScriptNamingService(new ModelNamingService());
const nestedTypeDeclarationService = new NestedTypeDeclarationService(
  new SourceFileRendererService(),
);
const typePositionService = new TypePositionService();
const typeDeclarationService = new TypeDeclarationService({
  sourceFileRendererService: new SourceFileRendererService(),
  typeScriptNamingService,
  nestedTypeDeclarationService,
  literalTypeService: new LiteralTypeService(),
  composedTypeService: new ComposedTypeService(
    typePositionService,
    new IndexSignatureService(),
    new ScalarCompositionService(),
  ),
  indexSignatureService: new IndexSignatureService(),
  typePositionService,
});
const typeShapeService = new TypeShapeService(
  typeDeclarationService,
  nestedTypeDeclarationService,
  new ComposedTypeService(
    typePositionService,
    new IndexSignatureService(),
    new ScalarCompositionService(),
  ),
  typePositionService,
);
/** A response scope over no declared models, for a declaration that composes none. */
const noModelsScope = typePositionService.buildScope(TypePosition.response, []);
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

/**
 * Builds a string enum, in the given member order.
 */
function buildStringEnum(values: readonly string[], isNullable: boolean): IEnumTypeReference {
  return {
    kind: TypeReferenceKind.enum,
    primitive: PrimitiveKind.string,
    members: values.map((value) => ({ value, name: null, description: null, deprecation: null })),
    isNullable,
    isNominal: false,
    namingOverrides: [],
  };
}

/**
 * Builds a declared model whose schema is the given non-object type.
 */
function buildModelOf(name: string, nonObjectType: TypeReference): IModelDefinition {
  return {
    name,
    specPointer: '',
    resourcePath: ['things'],
    properties: [],
    additionalProperties: null,
    composedModels: [],
    unmergedTypes: [],
    nonObjectType,
    description: null,
    aliasOf: null,
    deprecation: null,
    paramsModelName: null,
    excludedTargets: [],
    isForced: false,
    isParamsForced: false,
    keepsGoParamsName: false,
    namingOverrides: [],
  };
}

const emptyObject: IObjectTypeReference = {
  kind: TypeReferenceKind.object,
  isEmptyObject: false,
  properties: [],
  additionalProperties: null,
  composedModels: [],
  unmergedTypes: [],
  isNullable: false,
  nestedName: null,
  namingOverrides: [],
  hasArraySuffix: false,
};

/**
 * Builds the SDK model of the shapes fixture through the real pipeline.
 *
 * @param configFile - the config under the fixture directory to build with.
 * @returns the model.
 */
async function buildShapesModel(configFile: string): Promise<ISdkModel> {
  const { yamlSourceService } = createSourcePositionsModule();
  const configModule = createConfigModule(yamlSourceService);
  const openapiModule = createOpenapiModule(yamlSourceService, new NodeRemoteDocumentFetcher(null));
  const { sdkModelBuilderService } = createSdkModelModule(openapiModule, configModule);
  const collector = new DiagnosticCollector(diagnosticCatalogue);
  const configDocument = configModule.configLoaderService.load(
    join(fixtureDirectory, configFile),
    collector,
  );
  const config = configModule.configValidationService.validate(configDocument, collector);
  const spec = await openapiModule.specLoaderService.load(
    {
      specPaths: [join(fixtureDirectory, 'openapi.yml')],
      allowRemoteRefs: false,
      readPaths: [],
      transforms: [],
      configPositions: null,
    },
    collector,
  );
  if (config === null || spec === null) {
    throw new Error(`the shapes fixture did not load with ${configFile}`);
  }
  return sdkModelBuilderService.build(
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
}

describe('TypeDeclarationService through TypeScriptWriter (F7 shapes)', () => {
  const { typeScriptWriter } = createTypescriptModule();

  it("ModelInfo writes type: 'model' and capabilities: ModelCapabilities | null", async () => {
    const model = await buildShapesModel('model-info.stainless.yml');

    const files = await typeScriptWriter.write(model, context);
    const modelsFile = files.find(({ path }) => path === 'src/resources/models.ts')?.content ?? '';

    expect(modelsFile).toContain("type: 'model';");
    expect(modelsFile).toContain('capabilities: ModelCapabilities | null;');
  });

  it('a pure map writes Record<string, T>', () => {
    expect(
      typeDeclarationService.renderType(
        { ...emptyObject, additionalProperties: text },
        noModelsScope,
      ),
    ).toBe('Record<string, string>');
  });

  it("an enum [end_turn, max_tokens] writes 'end_turn' | 'max_tokens'", () => {
    expect(
      typeDeclarationService.renderType(
        buildStringEnum(['end_turn', 'max_tokens'], false),
        noModelsScope,
      ),
    ).toBe("'end_turn' | 'max_tokens'");
  });

  it("an enum [a, b, null] writes 'a' | 'b' | null", () => {
    expect(
      typeDeclarationService.renderType(buildStringEnum(['a', 'b'], true), noModelsScope),
    ).toBe("'a' | 'b' | null");
  });

  it("a declared enum model writes export type StopReason = 'end_turn' | 'max_tokens'", () => {
    const declaration = typeDeclarationService.buildModelDeclaration(
      buildModelOf('StopReason', buildStringEnum(['end_turn', 'max_tokens'], false)),
      noModelsScope,
    );

    expect(declaration).toMatchObject({
      kind: TypeScriptDeclarationKind.typeAlias,
      name: 'StopReason',
      isExported: true,
      initializer: "'end_turn' | 'max_tokens'",
      members: [],
    });
  });

  it('a declared array model writes export type Tags = Array<string>', () => {
    const declaration = typeDeclarationService.buildModelDeclaration(
      buildModelOf('Tags', {
        kind: TypeReferenceKind.array,
        items: text,
        minItems: null,
        maxItems: null,
        isNullable: false,
        namingOverrides: [],
      }),
      noModelsScope,
    );

    expect(declaration).toMatchObject({
      kind: TypeScriptDeclarationKind.typeAlias,
      name: 'Tags',
      initializer: 'Array<string>',
    });
  });

  it('a declared constant and primitive model write type aliases of a literal and of the primitive', () => {
    const constantModel = buildModelOf('ModelKind', {
      kind: TypeReferenceKind.constant,
      value: 'model',
      isNullable: false,
      isNominal: false,
    });

    expect(
      typeDeclarationService.buildModelDeclaration(constantModel, noModelsScope).initializer,
    ).toBe("'model'");
    expect(
      typeDeclarationService.buildModelDeclaration(buildModelOf('Label', text), noModelsScope)
        .initializer,
    ).toBe('string');
  });

  it('lists an empty object, and writes properties beside additionalProperties without listing them', () => {
    const property = {
      wireName: 'id',
      type: text,
      isRequired: true,
      description: null,
      ...carriedNone,
    };
    const listShapes = (reference: TypeReference): string[] =>
      typeShapeService
        .listTypeShapes(reference, 'model Thing', '/components/schemas/Thing')
        .map(({ kind, description }) => `${kind} ${description}`);

    expect(
      listShapes({ ...emptyObject, properties: [property], additionalProperties: text }),
    ).toEqual([]);
    expect(listShapes({ ...emptyObject, isEmptyObject: true })).toEqual([
      'emptyObject model Thing, an inline object: an x-stainless-empty-object object',
    ]);
  });

  it('lists a required constant request parameter, which Stainless fills in, at the parameter', () => {
    const methodShapeService = new MethodShapeService(
      typeDeclarationService,
      typeScriptNamingService,
    );

    expect(
      methodShapeService.listMethodShapes(
        'things',
        {
          name: 'create',
          specPointer: '/paths/~1things/post',
          httpMethod: HttpMethod.post,
          path: '/things',
          parameters: [
            {
              wireName: 'type',
              specPointer:
                '/paths/~1things/post/requestBody/content/application~1json/schema/properties/type',
              location: ParameterLocation.body,
              type: {
                kind: TypeReferenceKind.constant,
                value: 'thing',
                isNullable: false,
                isNominal: false,
              },
              contentMediaType: null,
              isRequired: true,
              isPositional: false,
              isSoftRequired: false,
              defaultValue: null,
              isDefaultSent: false,
              paginationPurpose: null,
              deprecation: null,
              excludedTargets: [],
            },
          ],
          paramsTypeName: 'ThingCreateParams',
          bodyParameterName: null,
          requestMediaType: 'application/json',
          responseType: null,
          responseEnvelopeProperty: null,
          isResponseEnvelopePropertyRequired: false,
          responseTypeName: null,
          responseMediaType: null,
          unmodelledShapes: [],
          aliasOf: null,
          excludedTargets: [],
          deprecation: null,
          isDocumented: true,
          snippets: [],
          examples: [],
          requestMediaTypes: [],
          paramsComposedModels: [],
          pagination: null,
        },
        { initialisms: [], overrides: [] },
      ),
    ).toEqual([
      {
        kind: UnwritableShapeKind.requiredConstant,
        configKeyPath: null,
        specPointer:
          '/paths/~1things/post/requestBody/content/application~1json/schema/properties/type',
        owner: 'F19 (M1b)',
        description: "method things.create: required constant parameter 'type'",
      },
    ]);
  });

  it('writes a declared model whose schema is a union as a type alias, its inline variants as members', async () => {
    const model = await buildShapesModel('declared-union.stainless.yml');

    const files = await typeScriptWriter.write(model, context);
    const models = files.find(({ path }) => path === 'src/resources/models.ts')?.content ?? '';

    expect(typeScriptWriter.findUnwritableShapes(model)).toEqual([]);
    expect(models).toContain(
      'export type PaymentMethod = PaymentMethod.CardPayment | PaymentMethod.BankPayment;',
    );
    expect(models).toContain('export namespace PaymentMethod {');
    expect(models).toContain('export interface CardPayment {');
  });

  it('lists what a union variant cannot hold, rather than listing the union', () => {
    const emptyVariant: IObjectTypeReference = { ...emptyObject, isEmptyObject: true };
    const union: TypeReference = {
      kind: TypeReferenceKind.union,
      variants: [
        {
          name: 'Plain',
          type: text,
          discriminatorValue: null,
          deprecation: null,
          reference: null,
          excludedTargets: [],
          namingOverrides: [],
        },
        {
          name: 'Mixed',
          type: emptyVariant,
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

    expect(
      typeShapeService
        .listTypeShapes(union, 'model Thing', null)
        .map(({ kind, description }) => [kind, description]),
    ).toEqual([
      [
        UnwritableShapeKind.emptyObject,
        'model Thing, an inline object: an x-stainless-empty-object object',
      ],
    ]);
  });

  it('lists a request body with properties beside a oneOf rather than sending the fields alone', async () => {
    const model = await buildShapesModel('body-union.stainless.yml');

    expect(typeScriptWriter.findUnwritableShapes(model)).toContainEqual(
      expect.objectContaining({
        kind: UnwritableShapeKind.jsonBodyWithoutFields,
        specPointer: '/paths/~1payments/post/requestBody',
      }),
    );
  });

  it('writes an object with an unmerged part as { … } & (U), and lists nothing for it', () => {
    const union: TypeReference = {
      kind: TypeReferenceKind.union,
      variants: [
        {
          name: 'Text',
          type: text,
          discriminatorValue: null,
          deprecation: null,
          reference: null,
          excludedTargets: [],
          namingOverrides: [],
        },
        {
          name: 'Count',
          type: { ...text, primitive: PrimitiveKind.integer },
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
    const composed: TypeReference = {
      ...emptyObject,
      properties: [
        { wireName: 'id', type: text, isRequired: true, description: null, ...carriedNone },
      ],
      unmergedTypes: [union],
    };

    expect(typeDeclarationService.renderType(composed, noModelsScope)).toBe(
      '{ id: string; } & (string | number)',
    );
    expect(typeShapeService.listTypeShapes(composed, 'model Thing', null)).toEqual([]);
  });

  it('declares nested types in a namespace, and lists a nested object an interface cannot hold', () => {
    const address: IObjectTypeReference = {
      ...emptyObject,
      properties: [
        {
          wireName: 'line1',
          type: text,
          isRequired: true,
          description: 'The street.',
          ...carriedNone,
        },
      ],
      nestedName: { parentNames: ['ThingCreateParams'], name: 'Address' },
    };
    const property = {
      wireName: 'address',
      type: address,
      isRequired: false,
      description: null,
      ...carriedNone,
    };
    const [namespace] = typeDeclarationService.buildNestedNamespaces(
      'ThingCreateParams',
      [property],
      noModelsScope,
    );
    const withExtras = { ...address, additionalProperties: text };
    const [extrasNamespace] = typeDeclarationService.buildNestedNamespaces(
      'ThingCreateParams',
      [{ ...property, type: withExtras }],
      noModelsScope,
    );

    expect(typeDeclarationService.renderType(address, noModelsScope)).toBe(
      'ThingCreateParams.Address',
    );
    expect(namespace?.members.map(({ code }) => code)).toEqual([
      'export interface Address {\n/**\n * The street.\n */\nline1: string;\n}',
    ]);
    expect(
      typeShapeService
        .listNestedShapes('ThingCreateParams', [{ ...property, type: withExtras }], noModelsScope)
        .map(({ kind, description }) => [kind, description]),
    ).toEqual([]);
    expect(extrasNamespace?.members.map(({ code }) => code)).toEqual([
      'export interface Address {\n/**\n * The street.\n */\nline1: string;\n\n[k: string]: string;\n}',
    ]);
  });
  it('declares a nested object composing a model as a type alias of the intersection', () => {
    const address: IObjectTypeReference = {
      ...emptyObject,
      properties: [
        {
          wireName: 'line1',
          type: text,
          isRequired: true,
          description: 'The street.',
          ...carriedNone,
        },
      ],
      composedModels: [{ kind: TypeReferenceKind.model, name: 'Place', isNullable: false }],
      nestedName: { parentNames: ['ThingCreateParams'], name: 'Address' },
    };
    const [namespace] = typeDeclarationService.buildNestedNamespaces(
      'ThingCreateParams',
      [{ type: address, specPointer: null }],
      noModelsScope,
    );

    expect(namespace?.members.map(({ code }) => code)).toEqual([
      'export type Address = Place & {\n/**\n * The street.\n */\nline1: string;\n};',
    ]);
  });

  it('declares a composed response as a type alias that keeps its properties descriptions', () => {
    const response: TypeReference = {
      ...emptyObject,
      properties: [
        {
          wireName: 'id',
          type: text,
          isRequired: true,
          description: 'The id.',
          ...carriedNone,
        },
      ],
      composedModels: [{ kind: TypeReferenceKind.model, name: 'Base', isNullable: false }],
    };

    expect(
      typeDeclarationService.buildResponseDeclaration('ThingResponse', response, noModelsScope),
    ).toMatchObject({
      kind: TypeScriptDeclarationKind.typeAlias,
      initializer: 'Base & {\n/**\n * The id.\n */\nid: string;\n}',
    });
  });

  it('lists a nested type named like a model a nested type uses, which it would hide', () => {
    const merchantModel: TypeReference = {
      kind: TypeReferenceKind.model,
      name: 'Merchant',
      isNullable: false,
    };
    const merchant: IObjectTypeReference = {
      ...emptyObject,
      properties: [
        {
          wireName: 'parent',
          type: merchantModel,
          isRequired: true,
          description: null,
          ...carriedNone,
        },
      ],
      nestedName: { parentNames: ['Card'], name: 'Merchant' },
    };

    const merchantProperty: IPropertyModel = {
      wireName: 'merchant',
      type: merchant,
      isRequired: false,
      description: null,
      ...carriedNone,
      specPointer: '/components/schemas/Card/properties/merchant',
    };

    const shapes = typeShapeService.listNestedShapes('Card', [merchantProperty], noModelsScope);
    const shape = requireShape(shapes, UnwritableShapeKind.hiddenModel);

    expect(shapes).toHaveLength(1);
    expect(shape.specPointer).toBe('/components/schemas/Card/properties/merchant');
    expect(shape.description).toMatch(
      /nested type Card\.Merchant: inside namespace Card it would hide the model Merchant/,
    );
  });
});
