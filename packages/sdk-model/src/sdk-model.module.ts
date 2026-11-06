import type { IConfigModule } from '@stainlex/config';
import type { IOpenapiModule } from '@stainlex/openapi';

import { honouredExtensions } from './constants/honoured-extensions.constant.js';
import type { IMethodMappingServices } from './interfaces/i-method-mapping-services.js';
import type { IModelBuilderParts } from './interfaces/i-model-builder-parts.js';
import type { ISdkModelBuilderParts } from './interfaces/i-sdk-model-builder-parts.js';
import type { ISdkModelModule } from './interfaces/i-sdk-model-module.js';
import type { ISdkModelSharedServices } from './interfaces/i-sdk-model-shared-services.js';
import { createSchemaModelServices } from './sdk-model-schema.module.js';
import { AliasMethodMappingService } from './services/alias-method-mapping.service.js';
import { BodyParameterService } from './services/body-parameter.service.js';
import { ClientModelService } from './services/client-model.service.js';
import { ClientOptionModelService } from './services/client-option-model.service.js';
import { ConfigKeyOrderService } from './services/config-key-order.service.js';
import { EndpointAccountingService } from './services/endpoint-accounting.service.js';
import { EndpointShapeReportService } from './services/endpoint-shape-report.service.js';
import { EndpointShapeService } from './services/endpoint-shape.service.js';
import { EnvironmentModelService } from './services/environment-model.service.js';
import { ExtensionScanService } from './services/extension-scan.service.js';
import { ComponentUseService } from './services/component-use.service.js';
import { ExtensionScopeService } from './services/extension-scope.service.js';
import { MethodConfigReadService } from './services/method-config-read.service.js';
import { MethodExtensionService } from './services/method-extension.service.js';
import { MethodParameterService } from './services/method-parameter.service.js';
import { MethodTypeNamingService } from './services/method-type-naming.service.js';
import { ModelAttributeService } from './services/model-attribute.service.js';
import { ModelDeclarationService } from './services/model-declaration.service.js';
import { ModelReferenceService } from './services/model-reference.service.js';
import { ModelExtensionService } from './services/model-extension.service.js';
import { ModelDefinitionService } from './services/model-definition.service.js';
import { ModelRecommendationService } from './services/model-recommendation.service.js';
import { ExtensionValueService } from './services/extension-value.service.js';
import { PageAliasService } from './services/page-alias.service.js';
import { PaginationMatchService } from './services/pagination-match.service.js';
import { PaginationPurposeCheckService } from './services/pagination-purpose-check.service.js';
import { PaginationSchemeService } from './services/pagination-scheme.service.js';
import { PaginationService } from './services/pagination.service.js';
import { DefaultValueService } from './services/default-value.service.js';
import { MethodBindingService } from './services/method-binding.service.js';
import { ReadmeExampleService } from './services/readme-example.service.js';
import { ResourceMappingService } from './services/resource-mapping.service.js';
import { ResponseEnvelopeService } from './services/response-envelope.service.js';
import { ResourceTreeReportService } from './services/resource-tree-report.service.js';
import { ResourceTreeService } from './services/resource-tree.service.js';
import { SecurityRequirementService } from './services/security-requirement.service.js';
import { SecurityRoleCheckService } from './services/security-role-check.service.js';
import { SecuritySchemeAuthService } from './services/security-scheme-auth.service.js';
import { SdkModelBuilderService } from './services/sdk-model-builder.service.js';
import { SpecBindingService } from './services/spec-binding.service.js';
import { SpecReachabilityService } from './services/spec-reachability.service.js';
import { WebSocketEventService } from './services/web-socket-event.service.js';
import { WebSocketMethodService } from './services/web-socket-method.service.js';
import { WebhookUnwrapMethodService } from './services/webhook-unwrap-method.service.js';

/**
 * Wires the sdk-model package: constructs its services and hands them to the composition root.
 *
 * @param openapiModule - the openapi services: the reference resolver every `$ref` goes through,
 *   and the input hasher for `specHash` and `configHash`.
 * @param configModule - the config services the extension scan reuses, and the edition service
 *   that answers which SDK-model edition switches are on.
 * @returns the sdk-model services. All are stateless, so one instance serves the whole run.
 * @remarks
 * `KeyPathService` is constructed in `createSchemaModelServices` rather than taken from the config
 * module, because it is stateless apart from a pattern cache and the config module does not expose
 * it. The config module's key-ownership registry and unhonoured-key report serve the extension scan:
 * one suggests a misspelt name, the other decides F2's severity tier. Every stateless service is
 * built once; most are shared through `ISdkModelSharedServices`.
 */
export function createSdkModelModule(
  openapiModule: IOpenapiModule,
  configModule: IConfigModule,
): ISdkModelModule {
  const shared = createSchemaModelServices(openapiModule, configModule);
  const { keyPathService, modelNamingService, specPointerService, schemaDiagnosticService } =
    shared;
  const specReachabilityService = new SpecReachabilityService(specPointerService);
  const extensionValueService = new ExtensionValueService(openapiModule.referenceResolverService);
  const endpointShapeService = new EndpointShapeService(
    specPointerService,
    openapiModule.referenceResolverService,
    schemaDiagnosticService,
    shared.mediaTypeChoiceService,
  );
  const endpointAccountingService = new EndpointAccountingService(
    specPointerService,
    keyPathService,
    endpointShapeService,
  );
  const mapping = createMethodMappingServices(openapiModule, shared, endpointShapeService);
  const sdkModelBuilderService = new SdkModelBuilderService({
    configKeyOrderService: new ConfigKeyOrderService(keyPathService),
    endpointAccountingService,
    extensionScanService: new ExtensionScanService(
      {
        specPointerService,
        keyOwnershipRegistryService: configModule.keyOwnershipRegistryService,
        unhonouredKeyReportService: configModule.unhonouredKeyReportService,
        specReachabilityService,
        extensionValueService,
        extensionScopeService: new ExtensionScopeService(specPointerService, extensionValueService),
        componentUseService: new ComponentUseService(specPointerService),
      },
      honouredExtensions,
    ),
    ...createModelParts(shared, specReachabilityService, mapping.modelReferenceService),
    modelNamingService,
    resourceTreeService: createResourceTreeService(shared, endpointAccountingService, mapping),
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
    paginationService: new PaginationService(
      new PaginationMatchService(),
      new PageAliasService(modelNamingService),
      keyPathService,
    ),
    parameterSerialisationService: shared.parameterSerialisationService,
    webSocketMethodService: mapping.webSocketMethodService,
    webhookUnwrapMethodService: mapping.webhookUnwrapMethodService,
  });
  return { sdkModelBuilderService, modelNamingService };
}

/**
 * Wires the services more than one part shares an instance of: a method's config reading, a schema
 * URI's resolution, and the websocket and webhook-unwrap mapping (F6, F7, F14, F17).
 *
 * @param openapiModule - the openapi services: the JSONPath service and the reference resolver.
 * @param shared - the shared services.
 * @param endpointShapeService - follows a webhook operation's request body, as an endpoint's.
 * @returns the method-mapping services.
 */
function createMethodMappingServices(
  openapiModule: IOpenapiModule,
  shared: ISdkModelSharedServices,
  endpointShapeService: EndpointShapeService,
): IMethodMappingServices {
  const { keyPathService, specPointerService } = shared;
  const modelReferenceService = new ModelReferenceService(
    specPointerService,
    openapiModule.transformTargetService,
    openapiModule.referenceResolverService,
    shared.modelNamingService,
  );
  const methodConfigReadService = new MethodConfigReadService(
    keyPathService,
    shared.targetAttributeService,
  );
  const webSocketMethodService = new WebSocketMethodService(
    keyPathService,
    methodConfigReadService,
    new WebSocketEventService({
      keyPathService,
      modelReferenceService,
      typeReferenceService: shared.typeReferenceService,
      schemaDiagnosticService: shared.schemaDiagnosticService,
      specPointerService,
      unionModelService: shared.unionModelService,
    }),
  );
  const webhookUnwrapMethodService = new WebhookUnwrapMethodService({
    keyPathService,
    specPointerService,
    schemaDiagnosticService: shared.schemaDiagnosticService,
    endpointShapeService,
    typeReferenceService: shared.typeReferenceService,
    methodConfigReadService,
  });
  return {
    modelReferenceService,
    methodConfigReadService,
    webSocketMethodService,
    webhookUnwrapMethodService,
  };
}

/**
 * Wires the resource tree, with the mapping, binding and method services it hands each resource and
 * method to.
 *
 * @param shared - the shared services.
 * @param endpointAccountingService - the endpoint accounting the builder also runs.
 * @param mapping - each method's config reading, and the websocket and webhook-unwrap mapping.
 * @returns the resource-tree service.
 */
function createResourceTreeService(
  shared: ISdkModelSharedServices,
  endpointAccountingService: EndpointAccountingService,
  mapping: IMethodMappingServices,
): ResourceTreeService {
  const { keyPathService, modelNamingService, specPointerService, typeReferenceService } = shared;
  const methodBindingService = new MethodBindingService({
    methodParameterService: new MethodParameterService({
      typeReferenceService,
      keyPathService,
      propertyExtensionService: shared.propertyExtensionService,
      defaultValueService: new DefaultValueService(
        shared.schemaDiagnosticService,
        typeReferenceService,
        specPointerService,
      ),
      specPointerService,
      bodyParameterService: new BodyParameterService(
        typeReferenceService,
        shared.propertyExtensionService,
        specPointerService,
        shared.schemaExtensionService,
      ),
      parameterSerialisationService: shared.parameterSerialisationService,
      schemaDiagnosticService: shared.schemaDiagnosticService,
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
    mediaTypeChoiceService: shared.mediaTypeChoiceService,
  });
  return new ResourceTreeService(
    new ResourceTreeReportService(keyPathService),
    modelNamingService,
    shared.targetAttributeService,
    new ResourceMappingService({
      keyPathService,
      methodBindingService,
      endpointAccountingService,
      methodConfigReadService: mapping.methodConfigReadService,
      aliasMethodMappingService: new AliasMethodMappingService(mapping.methodConfigReadService),
      webSocketMethodService: mapping.webSocketMethodService,
      webhookUnwrapMethodService: mapping.webhookUnwrapMethodService,
    }),
  );
}

/**
 * Wires the services that declare, define and recommend models (F7).
 *
 * @param shared - the shared services.
 * @param specReachabilityService - tells which schemas configured methods reach, for recommendations.
 * @param modelReferenceService - reads each model's `openapi_uri`, as the websocket mapping reads its
 *   schema URIs.
 * @returns the builder's model parts.
 */
function createModelParts(
  shared: ISdkModelSharedServices,
  specReachabilityService: SpecReachabilityService,
  modelReferenceService: ModelReferenceService,
): IModelBuilderParts {
  const { specPointerService, schemaDiagnosticService, targetAttributeService } = shared;
  return {
    modelDeclarationService: new ModelDeclarationService({
      modelReferenceService,
      typeReferenceService: shared.typeReferenceService,
      modelAttributeService: new ModelAttributeService(
        targetAttributeService,
        shared.schemaExtensionService,
      ),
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
      namingOverrideExtensionService: shared.namingOverrideExtensionService,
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
  return {
    specBindingService: new SpecBindingService(
      specPointerService,
      keyPathService,
      new MethodExtensionService(
        schemaDiagnosticService,
        configModule.keyOwnershipRegistryService,
        shared.targetAttributeService,
      ),
      schemaDiagnosticService,
    ),
    clientModelService: new ClientModelService({
      modelNamingService: shared.modelNamingService,
      clientOptionModelService: new ClientOptionModelService(keyPathService),
      environmentModelService: new EnvironmentModelService(keyPathService),
      keyPathService,
      securitySchemeAuthService: new SecuritySchemeAuthService(
        specPointerService,
        keyPathService,
        schemaDiagnosticService,
        shared.securitySchemeSourceService,
      ),
      securitySchemeSourceService: shared.securitySchemeSourceService,
      securityRoleCheckService: new SecurityRoleCheckService(keyPathService),
      securityRequirementService: new SecurityRequirementService(keyPathService),
      specPointerService,
    }),
  };
}
