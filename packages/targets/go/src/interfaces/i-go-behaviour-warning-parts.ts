import type { GoNamingService } from '../services/go-naming.service.js';
import type { SurfaceSelectionService } from '../services/surface-selection.service.js';
import type { V1TypeService } from '../services/v1-type.service.js';

/**
 * The services `GoBehaviourWarningService` finds the name findings with.
 */
export interface IGoBehaviourWarningParts {
  /** Names each inline enum. */
  v1TypeService: V1TypeService;
  /** Names each method's params type, which owns its body fields' inline enums, and finds an enum value with no observed name. */
  goNamingService: GoNamingService;
  /** Selects the surface, which says which fields a method's inline enums are on. */
  surfaceSelectionService: SurfaceSelectionService;
}
