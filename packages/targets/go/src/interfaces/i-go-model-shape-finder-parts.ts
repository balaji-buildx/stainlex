import type { GoNamingService } from '../services/go-naming.service.js';
import type { ParamTypeService } from '../services/param-type.service.js';
import type { ResponseTypeService } from '../services/response-type.service.js';
import type { SharedFileService } from '../services/shared-file.service.js';
import type { V1TypeService } from '../services/v1-type.service.js';

/**
 * The services `GoModelShapeFinder` asks which declared models the writer writes.
 */
export interface IGoModelShapeFinderParts {
  /** Says where a model is placed, and whether it may be. */
  sharedFileService: SharedFileService;
  /** Says which models v1 writes. */
  v1TypeService: V1TypeService;
  /** Writes the v2 response types. */
  responseTypeService: ResponseTypeService;
  /** Says which params forms v2 writes. */
  paramTypeService: ParamTypeService;
  /** Says whether a value has an observed Go name, for a refusal's owner. */
  goNamingService: GoNamingService;
}
