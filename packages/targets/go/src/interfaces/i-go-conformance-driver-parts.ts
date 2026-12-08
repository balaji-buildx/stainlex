import type { GoDriverFileService } from '../services/go-driver-file.service.js';
import type { GoSourceService } from '../services/go-source.service.js';
import type { ModulePathService } from '../services/module-path.service.js';

/**
 * The services the Go conformance driver composes, each the writer's own, so the driver names and
 * types everything as the writer does.
 */
export interface IGoConformanceDriverParts {
  /** Writes `calls.go`, the part of the driver each SDK and surface has its own. */
  goDriverFileService: GoDriverFileService;
  /** Sorts the template's imports. */
  goSourceService: GoSourceService;
  /** Names the SDK's module. */
  modulePathService: ModulePathService;
}
