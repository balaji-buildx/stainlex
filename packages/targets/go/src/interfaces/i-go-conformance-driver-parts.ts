import type { GoNamingService } from '../services/go-naming.service.js';
import type { GoSourceService } from '../services/go-source.service.js';
import type { GoTypeService } from '../services/go-type.service.js';
import type { ModulePathService } from '../services/module-path.service.js';
import type { SurfaceSelectionService } from '../services/surface-selection.service.js';

/**
 * The services the Go conformance driver composes, each the writer's own, so the driver names and
 * types everything as the writer does.
 */
export interface IGoConformanceDriverParts {
  /** Names the methods, options and params. */
  goNamingService: GoNamingService;
  /** Says what each method returns and each field's type. */
  goTypeService: GoTypeService;
  /** Sorts the template's imports. */
  goSourceService: GoSourceService;
  /** Names the SDK's module. */
  modulePathService: ModulePathService;
  /** Selects the surface the names are written for. */
  surfaceSelectionService: SurfaceSelectionService;
}
