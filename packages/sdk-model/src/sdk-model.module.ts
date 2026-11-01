import { type IConfigModule, KeyPathService } from '@stainlex/config';
import type { IOpenapiModule } from '@stainlex/openapi';

import { honouredExtensions } from './constants/honoured-extensions.constant.js';
import type { IModelDeclarationParts } from './interfaces/i-model-declaration-parts.js';
import type { INormalizerParts } from './interfaces/i-normalizer-parts.js';
import type { ITypeReferenceParts } from './interfaces/i-type-reference-parts.js';
import type { ISdkModelModule } from './interfaces/i-sdk-model-module.js';
import { ClientModelService } from './services/client-model.service.js';
import { ConfigKeyOrderService } from './services/config-key-order.service.js';
import { EndpointAccountingService } from './services/endpoint-accounting.service.js';
import { ExtensionScanService } from './services/extension-scan.service.js';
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
import { PrimitiveModelService } from './services/primitive-model.service.js';
import { EnumModelService } from './services/enum-model.service.js';
import { MethodBindingService } from './services/method-binding.service.js';
import { ResourceMappingService } from './services/resource-mapping.service.js';
import { ResponseEnvelopeService } from './services/response-envelope.service.js';
import { ResourceTreeService } from './services/resource-tree.service.js';
import { SchemaDiagnosticService } from './services/schema-diagnostic.service.js';
import { SdkModelBuilderService } from './services/sdk-model-builder.service.js';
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
  const specReachabilityService = new SpecReachabilityService(openapiModule.specPointerService);
  const sdkModelBuilderService = new SdkModelBuilderService({
    configKeyOrderService: new ConfigKeyOrderService(keyPathService),
    endpointAccountingService: new EndpointAccountingService(
      openapiModule.specPointerService,
      keyPathService,
    ),
    extensionScanService: createExtensionScanService(
      openapiModule,
      configModule,
      specReachabilityService,
    ),
    modelDeclarationService: createModelDeclarationService(openapiModule, {
      typeReferenceService,
      modelNamingService,
      schemaDiagnosticService,
      keyPathService,
    }),
    modelDefinitionService: new ModelDefinitionService(
      openapiModule.specPointerService,
      typeReferenceService,
      new NestedTypeNamingService(modelNamingService),
    ),
    modelNamingService,
    modelRecommendationService: new ModelRecommendationService(
      specReachabilityService,
      openapiModule.specPointerService,
    ),
    resourceTreeService: createResourceTreeService(
      openapiModule,
      keyPathService,
      modelNamingService,
      typeReferenceService,
    ),
    clientModelService: new ClientModelService(modelNamingService, keyPathService),
    typeReferenceService,
    inputHashService: openapiModule.inputHashService,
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
    objectModelService: new ObjectModelService(schemaDiagnosticService, normalizerService),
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
 * The target-attribute and endpoint-accounting services are stateless, so this wiring builds its
 * own instances rather than sharing the builder's.
 */
function createResourceTreeService(
  openapiModule: IOpenapiModule,
  keyPathService: KeyPathService,
  modelNamingService: ModelNamingService,
  typeReferenceService: TypeReferenceService,
): ResourceTreeService {
  const targetAttributeService = new TargetAttributeService();
  const methodBindingService = new MethodBindingService({
    methodParameterService: new MethodParameterService(typeReferenceService, keyPathService),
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
  });
  return new ResourceTreeService(
    keyPathService,
    modelNamingService,
    targetAttributeService,
    new ResourceMappingService(
      keyPathService,
      methodBindingService,
      new EndpointAccountingService(openapiModule.specPointerService, keyPathService),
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
  const modelAttributeService = new ModelAttributeService(
    shared.schemaDiagnosticService,
    new TargetAttributeService(),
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
    ),
  });
}
