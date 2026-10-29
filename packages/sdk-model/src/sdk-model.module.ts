import { type IConfigModule, KeyPathService } from '@stainlex/config';
import type { IOpenapiModule } from '@stainlex/openapi';

import type { ISdkModelModule } from './interfaces/i-sdk-model-module.js';
import { ClientModelService } from './services/client-model.service.js';
import { ConfigKeyOrderService } from './services/config-key-order.service.js';
import { EndpointAccountingService } from './services/endpoint-accounting.service.js';
import { JsonPointerService } from './services/json-pointer.service.js';
import { MethodParameterService } from './services/method-parameter.service.js';
import { ModelDefinitionService } from './services/model-definition.service.js';
import { ModelNamingService } from './services/model-naming.service.js';
import { ResourceMappingService } from './services/resource-mapping.service.js';
import { SdkModelBuilderService } from './services/sdk-model-builder.service.js';
import { TypeReferenceService } from './services/type-reference.service.js';

/**
 * Wires the sdk-model package: constructs its services and hands them to the composition root.
 *
 * @param configModule - the config services: the edition service, which says whether an edition
 *   switches on a behaviour the SDK model must report.
 * @param openapiModule - the openapi services: the reference resolver every `$ref` goes through,
 *   and the input hasher for `specHash` and `configHash`.
 * @returns the sdk-model services. All are stateless, so one instance serves the whole run.
 * @remarks
 * `KeyPathService` is constructed here rather than taken from the config module, because it is
 * stateless apart from a pattern cache and `IConfigModule` does not expose it.
 */
export function createSdkModelModule(
  configModule: IConfigModule,
  openapiModule: IOpenapiModule,
): ISdkModelModule {
  const keyPathService = new KeyPathService();
  const jsonPointerService = new JsonPointerService();
  const modelNamingService = new ModelNamingService();
  const typeReferenceService = new TypeReferenceService(openapiModule.referenceResolverService);
  const sdkModelBuilderService = new SdkModelBuilderService({
    configKeyOrderService: new ConfigKeyOrderService(keyPathService),
    endpointAccountingService: new EndpointAccountingService(jsonPointerService),
    modelDefinitionService: new ModelDefinitionService(
      jsonPointerService,
      modelNamingService,
      typeReferenceService,
    ),
    resourceMappingService: new ResourceMappingService(
      keyPathService,
      modelNamingService,
      typeReferenceService,
      new MethodParameterService(typeReferenceService),
    ),
    clientModelService: new ClientModelService(modelNamingService, configModule.editionService),
    inputHashService: openapiModule.inputHashService,
  });
  return { sdkModelBuilderService, modelNamingService };
}
