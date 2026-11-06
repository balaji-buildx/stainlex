import type { OptionTransportService } from '../services/option-transport.service.js';
import type { ResourceFileService } from '../services/resource-file.service.js';
import type { ResourceLayoutService } from '../services/resource-layout.service.js';
import type { ResourceMethodService } from '../services/resource-method.service.js';
import type { ResourceTypeDeclarationService } from '../services/resource-type-declaration.service.js';

/** The services that write a resource's file, built together around one resource layout. */
export interface IResourceServices {
  /** Lays the resources out. */
  resourceLayoutService: ResourceLayoutService;
  /** Writes each resource's methods. */
  resourceMethodService: ResourceMethodService;
  /** Declares the types a resource holds. */
  resourceTypeDeclarationService: ResourceTypeDeclarationService;
  /** Writes a resource's file. */
  resourceFileService: ResourceFileService;
  /**
   * Writes what the client sends on every request: the default headers and the option transports,
   * in the client base and in each method's request.
   */
  optionTransportService: OptionTransportService;
}
