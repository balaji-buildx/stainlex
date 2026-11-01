import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { createConfigModule } from '@stainlex/config';
import { DiagnosticCollector, diagnosticCatalogue } from '@stainlex/diagnostics';
import { createOpenapiModule, NodeRemoteDocumentFetcher } from '@stainlex/openapi';
import {
  createSdkModelModule,
  defaultInitialisms,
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
import { UnwritableSdkModelException } from '@stainlex/writer-kit';
import { describe, expect, it } from 'vitest';

import { createTypescriptModule } from '../typescript.module.js';
import { NestedTypeDeclarationService } from './nested-type-declaration.service.js';
import { ResourceMethodService } from './resource-method.service.js';
import { SourceFileRendererService } from './source-file-renderer.service.js';
import { TypeDeclarationService } from './type-declaration.service.js';
import { TypeScriptNamingService } from './typescript-naming.service.js';

const fixtureDirectory = fileURLToPath(
  new URL('../../../../../test/fixtures/sdk-model/shapes/', import.meta.url),
);
const context = { generatorVersion: '0.0.0-test' };
const typeScriptNamingService = new TypeScriptNamingService(new ModelNamingService());
const typeDeclarationService = new TypeDeclarationService(
  typeScriptNamingService,
  new NestedTypeDeclarationService(new SourceFileRendererService()),
);
const text: IPrimitiveTypeReference = {
  kind: TypeReferenceKind.primitive,
  primitive: PrimitiveKind.string,
  format: null,
  constraints: null,
  isNullable: false,
};
/** A property's carried extensions when its schema sets none. */
const carriedNone = { paginationPurpose: null, terraform: null };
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

  it('the TS writer refuses a union', async () => {
    const model = await buildShapesModel('stainless.yml');

    await expect(typeScriptWriter.write(model, context)).rejects.toThrow(
      UnwritableSdkModelException,
    );
    await expect(typeScriptWriter.write(model, context)).rejects.toThrow(/union/);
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

  it('refuses properties beside additionalProperties, and a composition of declared models', () => {
    const property = {
      wireName: 'id',
      type: text,
      isRequired: true,
      description: null,
      ...carriedNone,
    };
    const model = { kind: TypeReferenceKind.model, name: 'Base', isNullable: false } as const;

    expect(() =>
      typeDeclarationService.renderType({
        ...emptyObject,
        properties: [property],
        additionalProperties: text,
      }),
    ).toThrow(/additionalProperties/);
    expect(() =>
      typeDeclarationService.renderType({ ...emptyObject, composedModels: [model] }),
    ).toThrow(/allOf composition of Base/);
    expect(() =>
      typeDeclarationService.renderType({ ...emptyObject, isEmptyObject: true }),
    ).toThrow(/x-stainless-empty-object object is written from F19/);
  });

  it('refuses a required constant request parameter, which Stainless fills in', () => {
    const resourceMethodService = new ResourceMethodService(
      typeScriptNamingService,
      typeDeclarationService,
    );

    expect(() =>
      resourceMethodService.buildMethodMember(
        'things',
        {
          name: 'create',
          httpMethod: HttpMethod.post,
          path: '/things',
          parameters: [
            {
              wireName: 'type',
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
        },
        { initialisms: defaultInitialisms, overrides: [] },
        'this._client',
      ),
    ).toThrow(UnwritableSdkModelException);
  });

  it('refuses a declared model whose schema is a union rather than writing an empty interface', async () => {
    const model = await buildShapesModel('declared-union.stainless.yml');

    await expect(typeScriptWriter.write(model, context)).rejects.toThrow(
      /model PaymentMethod.*a declared model whose schema is a union/,
    );
  });

  it('refuses a request body with properties beside a oneOf rather than sending the fields alone', async () => {
    const model = await buildShapesModel('body-union.stainless.yml');

    await expect(typeScriptWriter.write(model, context)).rejects.toThrow(
      /JSON request body with no named fields/,
    );
  });

  it('refuses an object with an unmerged part, such as an allOf union entry', () => {
    const union = {
      kind: TypeReferenceKind.union,
      variants: [],
      discriminatorProperty: null,
      isNullable: false,
    } as const;

    expect(() =>
      typeDeclarationService.renderType({ ...emptyObject, unmergedTypes: [union] }),
    ).toThrow(/intersection with a union/);
  });

  it('declares nested types in a namespace, and refuses a nested object an interface cannot hold', () => {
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
    expect(() =>
      typeDeclarationService.buildNestedNamespaces('ThingCreateParams', [
        { ...property, type: withExtras },
      ]),
    ).toThrow(
      /nested type ThingCreateParams\.Address yet: properties together with additionalProperties/,
    );
  });
  it('refuses a nested type named like a model a nested type uses, which it would hide', () => {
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

    expect(() =>
      typeDeclarationService.buildNestedNamespaces('Card', [
        {
          wireName: 'merchant',
          type: merchant,
          isRequired: false,
          description: null,
          ...carriedNone,
        },
      ]),
    ).toThrow(
      /nested type Card\.Merchant yet: inside namespace Card it would hide the model Merchant/,
    );
  });
});
