import type { GoNamingService } from '../services/go-naming.service.js';
import type { GoTypeService } from '../services/go-type.service.js';
import type { ModulePathService } from '../services/module-path.service.js';
import type { SurfaceSelectionService } from '../services/surface-selection.service.js';
import type { V1TypeService } from '../services/v1-type.service.js';

/**
 * The services `GoShapeFinderService` asks what the writer writes.
 */
export interface IGoShapeFinderParts {
  /** Says which types the writer writes on v2. */
  goTypeService: GoTypeService;
  /** Says which types the writer writes on v1. */
  v1TypeService: V1TypeService;
  /** Names each client option's field and each params type. */
  goNamingService: GoNamingService;
  /** Says whether the module path resolves. */
  modulePathService: ModulePathService;
  /** Selects the surface. */
  surfaceSelectionService: SurfaceSelectionService;
}
