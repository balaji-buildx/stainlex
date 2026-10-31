import { type IConfigModule, KeyPathService } from '@stainlex/config';
import type { IOpenapiModule } from '@stainlex/openapi';

import { honouredExtensions } from './constants/honoured-extensions.constant.js';
import type { IModelDeclarationParts } from './interfaces/i-model-declaration-parts.js';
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
import { ObjectModelService } from './services/object-model.service.js';
import { EnumModelService } from './services/enum-model.service.js';
import { ResourceMappingService } from './services/resource-mapping.service.js';
import { SchemaDiagnosticService } from './services/schema-diagnostic.service.js';
import { SdkModelBuilderService } from './services/sdk-model-builder.service.js';
import { SpecReachabilityService } from './services/spec-reachability.service.js';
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
  const typeReferenceService = new TypeReferenceService({
    referenceResolverService: openapiModule.referenceResolverService,
    specPointerService: openapiModule.specPointerService,
    schemaDiagnosticService,
    enumModelService: new EnumModelService(schemaDiagnosticService),
    unionModelService: new UnionModelService(modelNamingService, schemaDiagnosticService),
    objectModelService: new ObjectModelService(schemaDiagnosticService),
  });
  const specReachabilityService = new SpecReachabilityService(openapiModule.specPointerService);
  const sdkModelBuilderService = new SdkModelBuilderService({
    configKeyOrderService: new ConfigKeyOrderService(keyPathService),
    endpointAccountingService: new EndpointAccountingService(openapiModule.specPointerService),
    extensionScanService: new ExtensionScanService(
      {
        specPointerService: openapiModule.specPointerService,
        keyOwnershipRegistryService: configModule.keyOwnershipRegistryService,
        unhonouredKeyReportService: configModule.unhonouredKeyReportService,
        specReachabilityService,
      },
      honouredExtensions,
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
    resourceMappingService: createResourceMappingService(
      openapiModule,
      keyPathService,
      modelNamingService,
      typeReferenceService,
    ),
    clientModelService: new ClientModelService(modelNamingService, keyPathService),
    typeReferenceService,
    inputHashService: openapiModule.inputHashService,
    editionService: configModule.editionService,
  });
  return { sdkModelBuilderService, modelNamingService };
}

/**
 * Wires the resource mapping, with the method services it hands each method to.
 *
 * @param openapiModule - the openapi services; the pointer service reads request-body `$ref`s.
 * @param keyPathService - writes each method's key path.
 * @param modelNamingService - names each resource's type prefix and each method's types.
 * @param typeReferenceService - types each method's parameters and response.
 * @returns the resource-mapping service.
 */
function createResourceMappingService(
  openapiModule: IOpenapiModule,
  keyPathService: KeyPathService,
  modelNamingService: ModelNamingService,
  typeReferenceService: TypeReferenceService,
): ResourceMappingService {
  return new ResourceMappingService(keyPathService, modelNamingService, typeReferenceService, {
    methodParameterService: new MethodParameterService(typeReferenceService),
    methodTypeNamingService: new MethodTypeNamingService(
      modelNamingService,
      openapiModule.specPointerService,
      keyPathService,
      new NestedTypeNamingService(modelNamingService),
    ),
  });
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
  const modelAttributeService = new ModelAttributeService(shared.schemaDiagnosticService);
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
