import type { MethodOwnedTypeService } from '../services/method-owned-type.service.js';
import type { ResourceTypeDeclarationService } from '../services/resource-type-declaration.service.js';

/** The type declaration services `createResourceServices` shares among the resource writers. */
export interface IDeclarationServices {
  /** Declares a resource's models and its methods' own types. */
  resourceTypeDeclarationService: ResourceTypeDeclarationService;
  /** Declares the types a websocket or webhook method owns. */
  methodOwnedTypeService: MethodOwnedTypeService;
}
