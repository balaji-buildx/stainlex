import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { createConfigModule } from '@stainlex/config';
import { DiagnosticCollector, diagnosticCatalogue } from '@stainlex/diagnostics';
import { createOpenapiModule, NodeRemoteDocumentFetcher } from '@stainlex/openapi';
import {
  createSdkModelModule,
  HttpMethod,
  ModelNamingService,
  type IObjectTypeReference,
  type IPrimitiveTypeReference,
  type ISdkModel,
  ParameterLocation,
  PrimitiveKind,
  type TypeReference,
  TypeReferenceKind,
} from '@stainlex/sdk-model';
import { createSourcePositionsModule } from '@stainlex/source-positions';
import { UnwritableShapeKind } from '@stainlex/writer-kit';
import { describe, expect, it } from 'vitest';

import { createTypescriptModule } from '../typescript.module.js';
import { NestedTypeDeclarationService } from './nested-type-declaration.service.js';
import { MethodShapeService } from './method-shape.service.js';
import { SourceFileRendererService } from './source-file-renderer.service.js';
import { TypeDeclarationService } from './type-declaration.service.js';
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
const typeDeclarationService = new TypeDeclarationService(
  typeScriptNamingService,
  nestedTypeDeclarationService,
);
const typeShapeService = new TypeShapeService(typeDeclarationService, nestedTypeDeclarationService);
const text: IPrimitiveTypeReference = {
  kind: TypeReferenceKind.primitive,
  primitive: PrimitiveKind.string,
  format: null,
  constraints: null,
  isNullable: false,
};
/** A property's pointer and carried extensions, when neither matters to the test. */
const carriedNone = { specPointer: '', paginationPurpose: null, terraform: null };
const emptyObject: IObjectTypeReference = {
  kind: TypeReferenceKind.object,
  isEmptyObject: false,
  properties: [],
  additionalProperties: null,
  composedModels: [],
  unmergedTypes: [],
  isNullable: false,
  nestedName: null,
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
    },
    collector,
  );
}

describe('TypeDeclarationService through TypeScriptWriter (F7 shapes)', () => {
  const { typeScriptWriter } = createTypescriptModule();

  it('the TS writer lists a union, located at its schema', async () => {
    const model = await buildShapesModel('stainless.yml');

    const shape = requireShape(
      typeScriptWriter.findUnwritableShapes(model),
      UnwritableShapeKind.union,
    );

    expect(shape.owner).toBe('F21 (M1b)');
    expect(shape.description).toMatch(/a union of/);
  });

  it("ModelInfo writes type: 'model' and capabilities: ModelCapabilities | null", async () => {
    const model = await buildShapesModel('model-info.stainless.yml');

    const files = await typeScriptWriter.write(model, context);
    const modelsFile = files.find(({ path }) => path === 'src/resources/models.ts')?.content ?? '';

    expect(modelsFile).toContain("type: 'model';");
    expect(modelsFile).toContain('capabilities: ModelCapabilities | null;');
  });

  it('a pure map writes Record<string, T>; an enum keeps its primitive type', () => {
    expect(typeDeclarationService.renderType({ ...emptyObject, additionalProperties: text })).toBe(
      'Record<string, string>',
    );
    expect(
      typeDeclarationService.renderType({
        kind: TypeReferenceKind.enum,
        primitive: PrimitiveKind.string,
        members: [{ value: 'a', name: null, description: null, deprecation: null }],
        isNullable: true,
        isNominal: false,
      }),
    ).toBe('string | null');
  });

  it('lists properties beside additionalProperties, a composition of declared models and an empty object', () => {
    const property = {
      wireName: 'id',
      type: text,
      isRequired: true,
      description: null,
      ...carriedNone,
    };
    const model = { kind: TypeReferenceKind.model, name: 'Base', isNullable: false } as const;

    const listShapes = (reference: TypeReference): string[] =>
      typeShapeService
        .listTypeShapes(reference, 'model Thing', '/components/schemas/Thing')
        .map(({ kind, description }) => `${kind} ${description}`);

    expect(
      listShapes({ ...emptyObject, properties: [property], additionalProperties: text }),
    ).toEqual([
      'propertiesWithAdditionalProperties model Thing, an inline object: properties together with additionalProperties (D41)',
    ]);
    expect(listShapes({ ...emptyObject, composedModels: [model] })).toEqual([
      'composition model Thing, an inline object: an allOf composition of Base',
    ]);
    expect(listShapes({ ...emptyObject, isEmptyObject: true })).toEqual([
      'emptyObject model Thing, an inline object: an x-stainless-empty-object object',
    ]);
  });

  it('lists a required constant request parameter, which Stainless fills in, at the parameter', () => {
    const methodShapeService = new MethodShapeService(typeDeclarationService);

    expect(
      methodShapeService.listMethodShapes('things', {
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
            isRequired: true,
            isPositional: false,
            isSoftRequired: false,
            defaultValue: null,
            isDefaultSent: false,
            paginationPurpose: null,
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
        namingOverrides: [],
      }),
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

  it('lists a declared model whose schema is a union rather than writing an empty interface', async () => {
    const model = await buildShapesModel('declared-union.stainless.yml');

    expect(
      requireShape(typeScriptWriter.findUnwritableShapes(model), UnwritableShapeKind.nonObjectModel)
        .description,
    ).toMatch(/model PaymentMethod.*a declared model whose schema is a union/);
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

  it('lists an object with an unmerged part, such as an allOf union entry', () => {
    const union = {
      kind: TypeReferenceKind.union,
      variants: [],
      discriminatorProperty: null,
      isNullable: false,
    } as const;

    expect(
      typeShapeService
        .listTypeShapes({ ...emptyObject, unmergedTypes: [union] }, 'model Thing', null)
        .map(({ description }) => description),
    ).toEqual([
      'model Thing, an inline object: an intersection with a union (allOf, or oneOf/anyOf beside properties)',
    ]);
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
    const [namespace] = typeDeclarationService.buildNestedNamespaces('ThingCreateParams', [
      property,
    ]);
    const withExtras = { ...address, additionalProperties: text };

    expect(typeDeclarationService.renderType(address)).toBe('ThingCreateParams.Address');
    expect(namespace?.members.map(({ code }) => code)).toEqual([
      'export interface Address {\n/**\n * The street.\n */\nline1: string;\n}',
    ]);
    expect(
      typeShapeService
        .listNestedShapes('ThingCreateParams', [{ ...property, type: withExtras }])
        .map(({ kind, description }) => [kind, description]),
    ).toEqual([
      [
        UnwritableShapeKind.propertiesWithAdditionalProperties,
        'nested type ThingCreateParams.Address: properties together with additionalProperties (D41)',
      ],
    ]);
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

    const shapes = typeShapeService.listNestedShapes('Card', [
      {
        wireName: 'merchant',
        type: merchant,
        isRequired: false,
        description: null,
        ...carriedNone,
        specPointer: '/components/schemas/Card/properties/merchant',
      },
    ]);
    const shape = requireShape(shapes, UnwritableShapeKind.hiddenModel);

    expect(shapes).toHaveLength(1);
    expect(shape.specPointer).toBe('/components/schemas/Card/properties/merchant');
    expect(shape.description).toMatch(
      /nested type Card\.Merchant: inside namespace Card it would hide the model Merchant/,
    );
  });
});
