import type { GoNamingService } from '../services/go-naming.service.js';
import type { GoSourceRenderer } from '../services/go-source-renderer.service.js';
import type { GoSourceService } from '../services/go-source.service.js';
import type { GoTypeService } from '../services/go-type.service.js';
import type { V1TypeService } from '../services/v1-type.service.js';

/**
 * The stateless services `createGoModule` builds once and hands to every writer that needs them.
 */
export interface IGoSharedServices {
  /** Names every Go declaration. */
  goNamingService: GoNamingService;
  /** Writes the v2 types and the primitives both surfaces share. */
  goTypeService: GoTypeService;
  /** Aligns, wraps and imports as gofmt does. */
  goSourceService: GoSourceService;
  /** Lays out structs and value blocks as gofmt does. */
  goSourceRenderer: GoSourceRenderer;
  /** Writes the v1 types. */
  v1TypeService: V1TypeService;
}
