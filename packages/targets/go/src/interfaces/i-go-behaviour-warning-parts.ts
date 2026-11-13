import type { GoNamingService } from '../services/go-naming.service.js';
import type { SurfaceSelectionService } from '../services/surface-selection.service.js';
import type { V1TypeService } from '../services/v1-type.service.js';

/**
 * The services `GoBehaviourWarningService` finds the v1 name findings with.
 */
export interface IGoBehaviourWarningParts {
  /** Names each inline enum and finds a value with no observed name. */
  v1TypeService: V1TypeService;
  /** Names each method's params type, which owns its body fields' inline enums. */
  goNamingService: GoNamingService;
  /** Selects the surface: the findings are v1's. */
  surfaceSelectionService: SurfaceSelectionService;
}
