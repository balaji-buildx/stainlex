import type { MethodTypeDeclarationService } from '../services/method-type-declaration.service.js';
import type { PageParamsService } from '../services/page-params.service.js';
import type { ResourceLayoutService } from '../services/resource-layout.service.js';
import type { TypeDeclarationService } from '../services/type-declaration.service.js';
import type { TypePositionService } from '../services/type-position.service.js';
import type { TypeScriptNamingService } from '../services/typescript-naming.service.js';

/**
 * The services `ResourceTypeDeclarationService` declares a file's types with, grouped because they
 * travel together from the module into it.
 */
export interface IResourceTypeDeclarationParts {
  /** Lists the models TypeScript writes. */
  resourceLayoutService: ResourceLayoutService;
  /** Declares each type. */
  typeDeclarationService: TypeDeclarationService;
  /** Builds each type's scope and lists the models a type uses. */
  typePositionService: TypePositionService;
  /** Names each page alias and page class. */
  typeScriptNamingService: TypeScriptNamingService;
  /** Declares each method's own types: response, stream event and (split) params (F14). */
  methodTypeDeclarationService: MethodTypeDeclarationService;
  /** Finds the page params a paginated method's params type extends (F13). */
  pageParamsService: PageParamsService;
}
