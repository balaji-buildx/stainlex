import type { GoBehaviourWarningService } from '../services/go-behaviour-warning.service.js';
import type { GoModelShapeFinder } from '../services/go-model-shape-finder.service.js';
import type { GoSecuritySchemeShapeService } from '../services/go-security-scheme-shape.service.js';
import type { GoStreamingMethodService } from '../services/go-streaming-method.service.js';
import type { GoNamingService } from '../services/go-naming.service.js';
import type { GoTypeService } from '../services/go-type.service.js';
import type { NameCollisionService } from '../services/name-collision.service.js';
import type { ModulePathService } from '../services/module-path.service.js';
import type { SurfaceSelectionService } from '../services/surface-selection.service.js';
import type { PaginationSchemeService } from '../services/pagination-scheme.service.js';
import type { ParamTypeService } from '../services/param-type.service.js';
import type { ResponseTypeService } from '../services/response-type.service.js';
import type { V1PaginationSchemeService } from '../services/v1-pagination-scheme.service.js';
import type { V1TypeService } from '../services/v1-type.service.js';

/**
 * The services `GoUnwritableShapeFinder` asks what the writer writes and what it leaves out.
 */
export interface IGoUnwritableShapeFinderParts {
  /** Says which types the writer writes on v2. */
  goTypeService: GoTypeService;
  /** Says which types the writer writes on v1. */
  v1TypeService: V1TypeService;
  /** Writes the v2 response types and params forms. */
  responseTypeService: ResponseTypeService;
  /** Says which params forms and method parameters v2 writes. */
  paramTypeService: ParamTypeService;
  /** Refuses what the writer does not write of the declared models, and the unhonoured extensions. */
  goModelShapeFinder: GoModelShapeFinder;
  /** Warns of the behaviours the writer leaves out, and finds the `Go/NameNotAllowed` Notes. */
  goBehaviourWarningService: GoBehaviourWarningService;
  /** Refuses the streams the writer does not write. */
  goStreamingMethodService: GoStreamingMethodService;
  /** Says which paginated methods are written. */
  paginationSchemeService: PaginationSchemeService;
  /** Decides which schemes and paged methods v1 writes (task 464-P). */
  v1PaginationSchemeService: V1PaginationSchemeService;
  /** Finds the names the SDK would declare twice in one scope. */
  nameCollisionService: NameCollisionService;
  /** Names each client option's field and each params type. */
  goNamingService: GoNamingService;
  /** Refuses the security schemes whose credential the writer cannot send. */
  goSecuritySchemeShapeService: GoSecuritySchemeShapeService;
  /** Says whether the module path resolves. */
  modulePathService: ModulePathService;
  /** Selects the surface. */
  surfaceSelectionService: SurfaceSelectionService;
}
