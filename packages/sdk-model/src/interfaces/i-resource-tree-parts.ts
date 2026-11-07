import type { ClientOptionModelService } from '../services/client-option-model.service.js';
import type { ModelNamingService } from '../services/model-naming.service.js';
import type { ResourceMappingService } from '../services/resource-mapping.service.js';
import type { ResourceTreeReportService } from '../services/resource-tree-report.service.js';
import type { TargetAttributeService } from '../services/target-attribute.service.js';

/**
 * The services the resource tree is built with, grouped because they travel together and the
 * constructor would otherwise pass the parameter cap. Unconfirmed name.
 */
export interface IResourceTreeParts {
  /** Locates and reports what the tree leaves out or flags. */
  resourceTreeReportService: ResourceTreeReportService;
  /** Names each resource's type prefix. */
  modelNamingService: ModelNamingService;
  /** Reads each resource's excluded targets and deprecation. */
  targetAttributeService: TargetAttributeService;
  /** Maps each resource's methods. */
  resourceMappingService: ResourceMappingService;
  /** Reads each resource's `default_request_options.headers` (F10, M2a task 27). */
  clientOptionModelService: ClientOptionModelService;
}
