import type { GoNamingService } from '../services/go-naming.service.js';
import type { GoServiceRenderer } from '../services/go-service-renderer.service.js';
import type { GoSourceService } from '../services/go-source.service.js';
import type { ParamStructService } from '../services/param-struct.service.js';
import type { ResponseStructService } from '../services/response-struct.service.js';
import type { ResponseTypeService } from '../services/response-type.service.js';
import type { UnionService } from '../services/union.service.js';

/**
 * The services `GoResourceFileService` writes a v2 resource file with.
 */
export interface IGoResourceFileParts {
  /** Names the file, the params types and the fields. */
  goNamingService: GoNamingService;
  /** Writes the params structs. */
  paramStructService: ParamStructService;
  /** Says what each declared model is written as. */
  responseTypeService: ResponseTypeService;
  /** Writes the response structs and enums. */
  responseStructService: ResponseStructService;
  /** Writes the declared response unions. */
  unionService: UnionService;
  /** Aligns, wraps and imports as gofmt does. */
  goSourceService: GoSourceService;
  /** Writes the service and its methods, shared with v1. */
  goServiceRenderer: GoServiceRenderer;
}
