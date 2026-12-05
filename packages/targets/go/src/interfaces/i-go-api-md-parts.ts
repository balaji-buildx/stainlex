import type { GoServiceRenderer } from '../services/go-service-renderer.service.js';
import type { GoNamingService } from '../services/go-naming.service.js';
import type { GoTypeService } from '../services/go-type.service.js';
import type { ModulePathService } from '../services/module-path.service.js';
import type { PaginationSchemeService } from '../services/pagination-scheme.service.js';
import type { ResponseTypeService } from '../services/response-type.service.js';
import type { SurfaceSelectionService } from '../services/surface-selection.service.js';
import type { V1TypeService } from '../services/v1-type.service.js';

/**
 * The services `GoApiMdService` writes the types and the method entries of `api.md` with, each the
 * one the Go writer names and types with, so an entry never names a type the SDK lacks.
 */
export interface IGoApiMdParts {
  /** Names the services, methods and params types. */
  goNamingService: GoNamingService;
  /** Names a model's params form. */
  goTypeService: GoTypeService;
  /** Declares a method's arguments. */
  goServiceRenderer: GoServiceRenderer;
  /** Names a v2 model's kind and a v2 method's result. */
  responseTypeService: ResponseTypeService;
  /** Names a v1 model's kind, union forms and a v1 method's result. */
  v1TypeService: V1TypeService;
  /** Names a paged method's page type. */
  paginationSchemeService: PaginationSchemeService;
  /** Resolves the module path the entries link to. */
  modulePathService: ModulePathService;
  /** Selects the surface the SDK is written as. */
  surfaceSelectionService: SurfaceSelectionService;
}
