import type { EditionService } from '@stainlex/config';
import type { InputHashService } from '@stainlex/openapi';

import type { ClientModelService } from '../services/client-model.service.js';
import type { ConfigKeyOrderService } from '../services/config-key-order.service.js';
import type { EndpointAccountingService } from '../services/endpoint-accounting.service.js';
import type { ExtensionScanService } from '../services/extension-scan.service.js';
import type { ModelDefinitionService } from '../services/model-definition.service.js';
import type { ResourceMappingService } from '../services/resource-mapping.service.js';

/**
 * The services the builder runs, one per part of the SDK model.
 *
 * @remarks
 * Grouped because they travel together and the builder's constructor would otherwise pass the
 * parameter cap.
 */
export interface ISdkModelBuilderParts {
  /** Reads the config's key order. */
  configKeyOrderService: ConfigKeyOrderService;
  /** Lists the spec's endpoints and reports those left unbound. */
  endpointAccountingService: EndpointAccountingService;
  /** Checks the spec's `x-stainless-*` extensions against F8's catalogue. */
  extensionScanService: ExtensionScanService;
  /** Resolves and defines the declared models. */
  modelDefinitionService: ModelDefinitionService;
  /** Maps the config's resources and methods. */
  resourceMappingService: ResourceMappingService;
  /** Builds the client. */
  clientModelService: ClientModelService;
  /** Hashes the input files' raw bytes. */
  inputHashService: InputHashService;
  /** Answers whether an edition switch the SDK model honours is on (F3). */
  editionService: EditionService;
}
