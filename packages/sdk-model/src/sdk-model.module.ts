import { type IConfigModule, KeyPathService } from '@stainlex/config';
import type { IOpenapiModule } from '@stainlex/openapi';

import { honouredExtensions } from './constants/honoured-extensions.constant.js';
import type { ISchemaReaderServices } from './interfaces/i-schema-reader-services.js';
import type { ISdkModelBuilderParts } from './interfaces/i-sdk-model-builder-parts.js';
import type { ISdkModelModule } from './interfaces/i-sdk-model-module.js';
import type { ISdkModelSharedServices } from './interfaces/i-sdk-model-shared-services.js';
import { BodyParameterService } from './services/body-parameter.service.js';
import { CarriedExtensionService } from './services/carried-extension.service.js';
import { ClientModelService } from './services/client-model.service.js';
import { ConfigKeyOrderService } from './services/config-key-order.service.js';
import { EndpointAccountingService } from './services/endpoint-accounting.service.js';
import { EndpointShapeReportService } from './services/endpoint-shape-report.service.js';
import { EndpointShapeService } from './services/endpoint-shape.service.js';
import { ExtensionScanService } from './services/extension-scan.service.js';
import { MethodExtensionService } from './services/method-extension.service.js';
import { MethodParameterService } from './services/method-parameter.service.js';
import { MethodTypeNamingService } from './services/method-type-naming.service.js';
import { ModelAttributeService } from './services/model-attribute.service.js';
import { ModelDeclarationService } from './services/model-declaration.service.js';
import { ModelExtensionService } from './services/model-extension.service.js';
import { ModelDefinitionService } from './services/model-definition.service.js';
import { ModelNamingService } from './services/model-naming.service.js';
import { ModelRecommendationService } from './services/model-recommendation.service.js';
import { NestedTypeNamingService } from './services/nested-type-naming.service.js';
import { NormalizerService } from './services/normalizer.service.js';
import { ObjectModelService } from './services/object-model.service.js';
import { ExtensionValueService } from './services/extension-value.service.js';
import { ParameterSerialisationService } from './services/parameter-serialisation.service.js';
import { PaginationMatchService } from './services/pagination-match.service.js';
import { PaginationPurposeCheckService } from './services/pagination-purpose-check.service.js';
import { PaginationSchemeService } from './services/pagination-scheme.service.js';
import { PaginationService } from './services/pagination.service.js';
import { PrimitiveModelService } from './services/primitive-model.service.js';
import { PropertyExtensionService } from './services/property-extension.service.js';
import { EnumModelService } from './services/enum-model.service.js';
import { MethodBindingService } from './services/method-binding.service.js';
import { ReadmeExampleService } from './services/readme-example.service.js';
import { ResourceMappingService } from './services/resource-mapping.service.js';
import { ResponseEnvelopeService } from './services/response-envelope.service.js';
import { ResourceTreeReportService } from './services/resource-tree-report.service.js';
import { ResourceTreeService } from './services/resource-tree.service.js';
import { SchemaDiagnosticService } from './services/schema-diagnostic.service.js';
import { SchemaExtensionService } from './services/schema-extension.service.js';
import { SecuritySchemeAuthService } from './services/security-scheme-auth.service.js';
import { SdkModelBuilderService } from './services/sdk-model-builder.service.js';
import { SpecBindingService } from './services/spec-binding.service.js';
import { SpecReachabilityService } from './services/spec-reachability.service.js';
import { TargetAttributeService } from './services/target-attribute.service.js';
import { TypeReferenceService } from './services/type-reference.service.js';
import { UnionModelService } from './services/union-model.service.js';

/**
 * Wires the sdk-model package: constructs its services and hands them to the composition root.
 *
 * @param openapiModule - the openapi services: the reference resolver every `$ref` goes through,
 *   and the input hasher for `specHash` and `configHash`.
 * @param configModule - the config services the extension scan reuses, and the edition service
 *   that answers which SDK-model edition switches are on.
 * @returns the sdk-model services. All are stateless, so one instance serves the whole run.
 * @remarks
 * `KeyPathService` is constructed here rather than taken from the config module, because it is
 * stateless apart from a pattern cache and the config module does not expose it. The config module's
 * key-ownership registry and unhonoured-key report serve the extension scan: one suggests a
 * misspelt name, the other decides F2's severity tier. Every stateless service is built once and
 * shared (`ISdkModelSharedServices`).
 */
export function createSdkModelModule(
  openapiModule: IOpenapiModule,
  configModule: IConfigModule,
): ISdkModelModule {
  const shared = createSharedServices(openapiModule, configModule);
  const { keyPathService, modelNamingService, specPointerService } = shared;
  const specReachabilityService = new SpecReachabilityService(specPointerService);
  const endpointAccountingService = new EndpointAccountingService(
    specPointerService,
    keyPathService,
    shared.endpointShapeService,
  );
  const sdkModelBuilderService = new SdkModelBuilderService({
    configKeyOrderService: new ConfigKeyOrderService(keyPathService),
    endpointAccountingService,
    extensionScanService: createExtensionScanService(
      openapiModule,
      configModule,
      specReachabilityService,
    ),
    ...createModelParts(openapiModule, shared, specReachabilityService),
    modelNamingService,
    resourceTreeService: createResourceTreeService(shared, endpointAccountingService),
    ...createSpecBindingParts(configModule, shared),
    inputHashService: openapiModule.inputHashService,
    readmeExampleService: new ReadmeExampleService(keyPathService),
    editionService: configModule.editionService,
    normalizerService: shared.normalizerService,
    paginationSchemeService: new PaginationSchemeService(
      shared.propertyExtensionService,
      new PaginationPurposeCheckService(keyPathService),
      keyPathService,
    ),
    paginationService: new PaginationService(new PaginationMatchService(), keyPathService),
    parameterSerialisationService: shared.parameterSerialisationService,
  });
  return { sdkModelBuilderService, modelNamingService };
}

/**
 * Builds the stateless services every part shares, each once.
 *
 * @param openapiModule - the openapi services: the reference resolver and the pointer service.
 * @param configModule - the edition service that answers whether normalizer V2 is on.
 * @returns the shared services.
 */
function createSharedServices(
  openapiModule: IOpenapiModule,
  configModule: IConfigModule,
): ISdkModelSharedServices {
  const { specPointerService, referenceResolverService } = openapiModule;
  const modelNamingService = new ModelNamingService();
  const schemaDiagnosticService = new SchemaDiagnosticService(specPointerService);
  const targetAttributeService = new TargetAttributeService();
  const { schemaExtensionService, unionModelService, propertyExtensionService } =
    createSchemaReaders(schemaDiagnosticService, targetAttributeService, modelNamingService);
  const normalizerService = new NormalizerService({
    schemaDiagnosticService,
    schemaExtensionService,
    modelNamingService,
    unionModelService,
    editionService: configModule.editionService,
    specPointerService,
    referenceResolverService,
  });
  const typeReferenceService = new TypeReferenceService({
    schemaDiagnosticService,
    schemaExtensionService,
    unionModelService,
    normalizerService,
    referenceResolverService,
    specPointerService,
    enumModelService: new EnumModelService(schemaDiagnosticService),
    objectModelService: new ObjectModelService(
      schemaDiagnosticService,
      normalizerService,
      propertyExtensionService,
    ),
    primitiveModelService: new PrimitiveModelService(schemaDiagnosticService),
  });
  return {
    keyPathService: new KeyPathService(),
    specPointerService,
    modelNamingService,
    schemaDiagnosticService,
    normalizerService,
    typeReferenceService,
    targetAttributeService,
    propertyExtensionService,
    schemaExtensionService,
    nestedTypeNamingService: new NestedTypeNamingService(modelNamingService),
    carriedExtensionService: new CarriedExtensionService(
      specPointerService,
      schemaDiagnosticService,
      targetAttributeService,
    ),
    endpointShapeService: new EndpointShapeService(specPointerService),
    parameterSerialisationService: new ParameterSerialisationService(
      schemaDiagnosticService,
      typeReferenceService,
    ),
  };
}

/**
 * Builds the services that read a schema's extensions.
 *
 * @param schemaDiagnosticService - raises the findings located in the spec, once per pointer.
 * @param targetAttributeService - resolves the targets a schema is excluded from.
 * @param modelNamingService - names union variants.
 * @returns the schema, union and property readers.
 */
function createSchemaReaders(
  schemaDiagnosticService: SchemaDiagnosticService,
  targetAttributeService: TargetAttributeService,
  modelNamingService: ModelNamingService,
): ISchemaReaderServices {
  const schemaExtensionService = new SchemaExtensionService(
    schemaDiagnosticService,
    targetAttributeService,
  );
  return {
    schemaExtensionService,
    unionModelService: new UnionModelService(
      modelNamingService,
      schemaDiagnosticService,
      schemaExtensionService,
    ),
    propertyExtensionService: new PropertyExtensionService(
      schemaDiagnosticService,
      schemaExtensionService,
    ),
  };
}

/**
 * Wires the extension scan with the honoured-extension table.
 *
 * @param openapiModule - the openapi services; the pointer service locates each extension.
 * @param configModule - the key-ownership registry, which suggests a misspelt extension, and the
 *   unhonoured-key report, which decides F2's severity tier.
 * @param specReachabilityService - tells a written node from one no generated target writes.
 * @returns the extension-scan service.
 */
function createExtensionScanService(
  openapiModule: IOpenapiModule,
  configModule: IConfigModule,
  specReachabilityService: SpecReachabilityService,
): ExtensionScanService {
  return new ExtensionScanService(
    {
      specPointerService: openapiModule.specPointerService,
      keyOwnershipRegistryService: configModule.keyOwnershipRegistryService,
      unhonouredKeyReportService: configModule.unhonouredKeyReportService,
      specReachabilityService,
      extensionValueService: new ExtensionValueService(openapiModule.referenceResolverService),
    },
    honouredExtensions,
  );
}

/**
 * Wires the resource tree, with the mapping, binding and method services it hands each resource and
 * method to.
 *
 * @param shared - the shared services.
 * @param endpointAccountingService - the endpoint accounting the builder also runs.
 * @returns the resource-tree service.
 */
function createResourceTreeService(
  shared: ISdkModelSharedServices,
  endpointAccountingService: EndpointAccountingService,
): ResourceTreeService {
  const { keyPathService, modelNamingService, specPointerService, typeReferenceService } = shared;
  const methodBindingService = new MethodBindingService({
    methodParameterService: new MethodParameterService({
      typeReferenceService,
      keyPathService,
      propertyExtensionService: shared.propertyExtensionService,
      specPointerService,
      bodyParameterService: new BodyParameterService(
        typeReferenceService,
        shared.propertyExtensionService,
        specPointerService,
      ),
      parameterSerialisationService: shared.parameterSerialisationService,
    }),
    responseEnvelopeService: new ResponseEnvelopeService(
      typeReferenceService,
      keyPathService,
      specPointerService,
    ),
    methodTypeNamingService: new MethodTypeNamingService(
      modelNamingService,
      specPointerService,
      keyPathService,
      shared.nestedTypeNamingService,
    ),
    carriedExtensionService: shared.carriedExtensionService,
    schemaExtensionService: shared.schemaExtensionService,
    endpointShapeReportService: new EndpointShapeReportService(
      specPointerService,
      shared.schemaDiagnosticService,
    ),
  });
  return new ResourceTreeService(
    new ResourceTreeReportService(keyPathService),
    modelNamingService,
    shared.targetAttributeService,
    new ResourceMappingService(
      keyPathService,
      methodBindingService,
      endpointAccountingService,
      shared.targetAttributeService,
    ),
  );
}

/**
 * Wires the services that declare, define and recommend models (F7).
 *
 * @param openapiModule - the openapi services: the JSONPath service.
 * @param shared - the shared services.
 * @param specReachabilityService - tells which schemas configured methods reach, for recommendations.
 * @returns the builder's model parts.
 */
function createModelParts(
  openapiModule: IOpenapiModule,
  shared: ISdkModelSharedServices,
  specReachabilityService: SpecReachabilityService,
): Pick<
  ISdkModelBuilderParts,
  'modelDeclarationService' | 'modelDefinitionService' | 'modelRecommendationService'
> {
  const { specPointerService, schemaDiagnosticService, targetAttributeService } = shared;
  const modelAttributeService = new ModelAttributeService(
    targetAttributeService,
    shared.schemaExtensionService,
  );
  return {
    modelDeclarationService: new ModelDeclarationService({
      specPointerService,
      transformTargetService: openapiModule.transformTargetService,
      typeReferenceService: shared.typeReferenceService,
      modelAttributeService,
      modelExtensionService: new ModelExtensionService({
        specPointerService,
        schemaDiagnosticService,
        schemaExtensionService: shared.schemaExtensionService,
        targetAttributeService,
        modelNamingService: shared.modelNamingService,
      }),
      modelNamingService: shared.modelNamingService,
      schemaDiagnosticService,
      keyPathService: shared.keyPathService,
    }),
    modelDefinitionService: new ModelDefinitionService({
      specPointerService,
      typeReferenceService: shared.typeReferenceService,
      nestedTypeNamingService: shared.nestedTypeNamingService,
      schemaExtensionService: shared.schemaExtensionService,
      modelNamingService: shared.modelNamingService,
    }),
    modelRecommendationService: new ModelRecommendationService(
      specReachabilityService,
      specPointerService,
    ),
  };
}

/**
 * Wires the config-versus-spec resolution (F8) and the client, which reads each security scheme's
 * `x-stainless-auth` through it.
 *
 * @param configModule - the key-ownership registry, which names the owner of a method key an
 *   `x-stainless-method` sets but the SDK model does not read.
 * @param shared - the shared services.
 * @returns the builder's spec-binding and client parts.
 */
function createSpecBindingParts(
  configModule: IConfigModule,
  shared: ISdkModelSharedServices,
): Pick<ISdkModelBuilderParts, 'specBindingService' | 'clientModelService'> {
  const { schemaDiagnosticService, keyPathService, specPointerService } = shared;
  const specBindingService = new SpecBindingService(
    specPointerService,
    keyPathService,
    new MethodExtensionService(
      schemaDiagnosticService,
      configModule.keyOwnershipRegistryService,
      shared.targetAttributeService,
    ),
    schemaDiagnosticService,
  );
  return {
    specBindingService,
    clientModelService: new ClientModelService(
      shared.modelNamingService,
      keyPathService,
      new SecuritySchemeAuthService(specPointerService, keyPathService, schemaDiagnosticService),
      specPointerService,
    ),
  };
}
