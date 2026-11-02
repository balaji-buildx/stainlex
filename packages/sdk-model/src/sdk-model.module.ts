import { type IConfigModule, KeyPathService } from '@stainlex/config';
import type { IOpenapiModule } from '@stainlex/openapi';

import { honouredExtensions } from './constants/honoured-extensions.constant.js';
import type { IModelDeclarationParts } from './interfaces/i-model-declaration-parts.js';
import type { INormalizerParts } from './interfaces/i-normalizer-parts.js';
import type { ITypeReferenceParts } from './interfaces/i-type-reference-parts.js';
import type { ISdkModelBuilderParts } from './interfaces/i-sdk-model-builder-parts.js';
import type { ISdkModelModule } from './interfaces/i-sdk-model-module.js';
import { CarriedExtensionService } from './services/carried-extension.service.js';
import { ClientModelService } from './services/client-model.service.js';
import { ConfigKeyOrderService } from './services/config-key-order.service.js';
import { EndpointAccountingService } from './services/endpoint-accounting.service.js';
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
import { PrimitiveModelService } from './services/primitive-model.service.js';
import { PropertyExtensionService } from './services/property-extension.service.js';
import { EnumModelService } from './services/enum-model.service.js';
import { MethodBindingService } from './services/method-binding.service.js';
import { ReadmeExampleService } from './services/readme-example.service.js';
import { ResourceMappingService } from './services/resource-mapping.service.js';
import { ResponseEnvelopeService } from './services/response-envelope.service.js';
import { ResourceTreeService } from './services/resource-tree.service.js';
import { SchemaDiagnosticService } from './services/schema-diagnostic.service.js';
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
 * misspelt name, the other decides F2's severity tier.
 */
export function createSdkModelModule(
  openapiModule: IOpenapiModule,
  configModule: IConfigModule,
): ISdkModelModule {
  const keyPathService = new KeyPathService();
  const modelNamingService = new ModelNamingService();
  const schemaDiagnosticService = new SchemaDiagnosticService(openapiModule.specPointerService);
  const unionModelService = new UnionModelService(modelNamingService, schemaDiagnosticService);
  const normalizerService = createNormalizerService(openapiModule, configModule, {
    schemaDiagnosticService,
    modelNamingService,
    unionModelService,
  });
  const typeReferenceService = createTypeReferenceService(openapiModule, {
    schemaDiagnosticService,
    unionModelService,
    normalizerService,
  });
  const shared = {
    typeReferenceService,
    modelNamingService,
    schemaDiagnosticService,
    keyPathService,
  };
  const specReachabilityService = new SpecReachabilityService(openapiModule.specPointerService);
  const sdkModelBuilderService = new SdkModelBuilderService({
    configKeyOrderService: new ConfigKeyOrderService(keyPathService),
    endpointAccountingService: new EndpointAccountingService(
      openapiModule.specPointerService,
      keyPathService,
      new EndpointShapeService(openapiModule.specPointerService, schemaDiagnosticService),
    ),
    extensionScanService: createExtensionScanService(
      openapiModule,
      configModule,
      specReachabilityService,
    ),
    ...createModelParts(openapiModule, shared, specReachabilityService),
    modelNamingService,
    resourceTreeService: createResourceTreeService(
      openapiModule,
      keyPathService,
      modelNamingService,
      typeReferenceService,
    ),
    ...createSpecBindingParts(openapiModule, configModule, shared),
    typeReferenceService,
    inputHashService: openapiModule.inputHashService,
    readmeExampleService: new ReadmeExampleService(keyPathService),
    editionService: configModule.editionService,
    normalizerService,
  });
  return { sdkModelBuilderService, modelNamingService };
}

/**
 * Wires the type-reference service with the per-shape services it hands each schema to (F7).
 *
 * @param openapiModule - the openapi services: the reference resolver and the pointer service.
 * @param shared - the services the module builds once and shares.
 * @returns the type-reference service.
 */
function createTypeReferenceService(
  openapiModule: IOpenapiModule,
  shared: Pick<
    ITypeReferenceParts,
    'schemaDiagnosticService' | 'unionModelService' | 'normalizerService'
  >,
): TypeReferenceService {
  const { schemaDiagnosticService, normalizerService } = shared;
  return new TypeReferenceService({
    ...shared,
    referenceResolverService: openapiModule.referenceResolverService,
    specPointerService: openapiModule.specPointerService,
    enumModelService: new EnumModelService(schemaDiagnosticService),
    objectModelService: new ObjectModelService(
      schemaDiagnosticService,
      normalizerService,
      new PropertyExtensionService(schemaDiagnosticService),
    ),
    primitiveModelService: new PrimitiveModelService(schemaDiagnosticService),
  });
}

/**
 * Wires the normalizer, which reads the `normalizerV2` switch (F7, D34, D42).
 *
 * @param openapiModule - the openapi services: the pointer service and the reference resolver.
 * @param configModule - the edition service that answers whether V2 is on.
 * @param shared - the services the module builds once and shares.
 * @returns the normalizer service.
 */
function createNormalizerService(
  openapiModule: IOpenapiModule,
  configModule: IConfigModule,
  shared: Pick<
    INormalizerParts,
    'schemaDiagnosticService' | 'modelNamingService' | 'unionModelService'
  >,
): NormalizerService {
  return new NormalizerService({
    ...shared,
    editionService: configModule.editionService,
    specPointerService: openapiModule.specPointerService,
    referenceResolverService: openapiModule.referenceResolverService,
  });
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
 * @param openapiModule - the openapi services; the pointer service reads request-body `$ref`s and
 *   locates endpoints.
 * @param keyPathService - writes each finding's key path.
 * @param modelNamingService - names each resource's type prefix and each method's types.
 * @param typeReferenceService - types each method's parameters and response.
 * @returns the resource-tree service.
 * @remarks
 * The target-attribute, endpoint-accounting, schema-diagnostic and extension-reading services are
 * stateless, so this wiring builds its own instances rather than sharing the builder's.
 */
function createResourceTreeService(
  openapiModule: IOpenapiModule,
  keyPathService: KeyPathService,
  modelNamingService: ModelNamingService,
  typeReferenceService: TypeReferenceService,
): ResourceTreeService {
  const targetAttributeService = new TargetAttributeService();
  const { specPointerService } = openapiModule;
  const schemaDiagnosticService = new SchemaDiagnosticService(specPointerService);
  const endpointShapeService = new EndpointShapeService(
    specPointerService,
    schemaDiagnosticService,
  );
  const methodBindingService = new MethodBindingService({
    methodParameterService: new MethodParameterService(
      typeReferenceService,
      keyPathService,
      new PropertyExtensionService(schemaDiagnosticService),
      specPointerService,
    ),
    responseEnvelopeService: new ResponseEnvelopeService(
      typeReferenceService,
      keyPathService,
      openapiModule.specPointerService,
    ),
    methodTypeNamingService: new MethodTypeNamingService(
      modelNamingService,
      openapiModule.specPointerService,
      keyPathService,
      new NestedTypeNamingService(modelNamingService),
    ),
    carriedExtensionService: new CarriedExtensionService(
      specPointerService,
      schemaDiagnosticService,
      targetAttributeService,
    ),
    endpointShapeService,
  });
  return new ResourceTreeService(
    keyPathService,
    modelNamingService,
    targetAttributeService,
    new ResourceMappingService(
      keyPathService,
      methodBindingService,
      new EndpointAccountingService(
        openapiModule.specPointerService,
        keyPathService,
        endpointShapeService,
      ),
      targetAttributeService,
    ),
  );
}

/**
 * Wires the model declaration, with the attribute and extension readers it hands each model to.
 *
 * @param openapiModule - the openapi services: the pointer and JSONPath services.
 * @param shared - the services the module builds once and shares.
 * @returns the model-declaration service.
 */
function createModelDeclarationService(
  openapiModule: IOpenapiModule,
  shared: Pick<
    IModelDeclarationParts,
    'typeReferenceService' | 'modelNamingService' | 'schemaDiagnosticService' | 'keyPathService'
  >,
): ModelDeclarationService {
  const targetAttributeService = new TargetAttributeService();
  const modelAttributeService = new ModelAttributeService(
    shared.schemaDiagnosticService,
    targetAttributeService,
  );
  return new ModelDeclarationService({
    ...shared,
    specPointerService: openapiModule.specPointerService,
    transformTargetService: openapiModule.transformTargetService,
    modelAttributeService,
    modelExtensionService: new ModelExtensionService(
      openapiModule.specPointerService,
      shared.schemaDiagnosticService,
      modelAttributeService,
      targetAttributeService,
    ),
  });
}

/**
 * Wires the services that declare, define and recommend models (F7).
 *
 * @param openapiModule - the openapi services: the pointer and JSONPath services.
 * @param shared - the services the module builds once and shares.
 * @param specReachabilityService - tells which schemas configured methods reach, for recommendations.
 * @returns the builder's model parts.
 */
function createModelParts(
  openapiModule: IOpenapiModule,
  shared: Pick<
    IModelDeclarationParts,
    'typeReferenceService' | 'modelNamingService' | 'schemaDiagnosticService' | 'keyPathService'
  >,
  specReachabilityService: SpecReachabilityService,
): Pick<
  ISdkModelBuilderParts,
  'modelDeclarationService' | 'modelDefinitionService' | 'modelRecommendationService'
> {
  const { specPointerService } = openapiModule;
  return {
    modelDeclarationService: createModelDeclarationService(openapiModule, shared),
    modelDefinitionService: new ModelDefinitionService(
      specPointerService,
      shared.typeReferenceService,
      new NestedTypeNamingService(shared.modelNamingService),
      new CarriedExtensionService(
        specPointerService,
        shared.schemaDiagnosticService,
        new TargetAttributeService(),
      ),
    ),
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
 * @param openapiModule - the openapi services; the pointer service locates each extension.
 * @param configModule - the key-ownership registry, which names the owner of a method key an
 *   `x-stainless-method` sets but the SDK model does not read.
 * @param shared - the services the module builds once and shares.
 * @returns the builder's spec-binding and client parts.
 */
function createSpecBindingParts(
  openapiModule: IOpenapiModule,
  configModule: IConfigModule,
  shared: Pick<
    IModelDeclarationParts,
    'modelNamingService' | 'schemaDiagnosticService' | 'keyPathService'
  >,
): Pick<ISdkModelBuilderParts, 'specBindingService' | 'clientModelService'> {
  const { schemaDiagnosticService, keyPathService } = shared;
  const specBindingService = new SpecBindingService(
    openapiModule.specPointerService,
    keyPathService,
    new MethodExtensionService(
      schemaDiagnosticService,
      configModule.keyOwnershipRegistryService,
      new TargetAttributeService(),
    ),
    schemaDiagnosticService,
  );
  return {
    specBindingService,
    clientModelService: new ClientModelService(
      shared.modelNamingService,
      keyPathService,
      specBindingService,
      openapiModule.specPointerService,
    ),
  };
}
