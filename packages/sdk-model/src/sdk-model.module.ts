import { type IConfigModule, KeyPathService } from '@stainlex/config';
import type { IOpenapiModule } from '@stainlex/openapi';

import { honouredExtensions } from './constants/honoured-extensions.constant.js';
import type { ISdkModelModule } from './interfaces/i-sdk-model-module.js';
import { ClientModelService } from './services/client-model.service.js';
import { ConfigKeyOrderService } from './services/config-key-order.service.js';
import { EndpointAccountingService } from './services/endpoint-accounting.service.js';
import { ExtensionScanService } from './services/extension-scan.service.js';
import { MethodParameterService } from './services/method-parameter.service.js';
import { ModelDefinitionService } from './services/model-definition.service.js';
import { ModelNamingService } from './services/model-naming.service.js';
import { ResourceMappingService } from './services/resource-mapping.service.js';
import { SdkModelBuilderService } from './services/sdk-model-builder.service.js';
import { SpecReachabilityService } from './services/spec-reachability.service.js';
import { TypeReferenceService } from './services/type-reference.service.js';

/**
 * Wires the sdk-model package: constructs its services and hands them to the composition root.
 *
 * @param openapiModule - the openapi services: the reference resolver every `$ref` goes through,
 *   and the input hasher for `specHash` and `configHash`.
 * @param configModule - the config services the extension scan reuses.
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
  const typeReferenceService = new TypeReferenceService(openapiModule.referenceResolverService);
  const sdkModelBuilderService = new SdkModelBuilderService({
    configKeyOrderService: new ConfigKeyOrderService(keyPathService),
    endpointAccountingService: new EndpointAccountingService(openapiModule.specPointerService),
    extensionScanService: new ExtensionScanService(
      {
        specPointerService: openapiModule.specPointerService,
        keyOwnershipRegistryService: configModule.keyOwnershipRegistryService,
        unhonouredKeyReportService: configModule.unhonouredKeyReportService,
        specReachabilityService: new SpecReachabilityService(openapiModule.specPointerService),
      },
      honouredExtensions,
    ),
    modelDefinitionService: new ModelDefinitionService(
      openapiModule.specPointerService,
      modelNamingService,
      typeReferenceService,
    ),
    resourceMappingService: new ResourceMappingService(
      keyPathService,
      modelNamingService,
      typeReferenceService,
      new MethodParameterService(typeReferenceService),
    ),
    clientModelService: new ClientModelService(modelNamingService, keyPathService),
    inputHashService: openapiModule.inputHashService,
  });
  return { sdkModelBuilderService, modelNamingService };
}
