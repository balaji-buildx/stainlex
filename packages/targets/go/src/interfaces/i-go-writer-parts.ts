import type { ILanguageProfile } from '@stainlex/writer-kit';

import type { GoBehaviourWarningService } from '../services/go-behaviour-warning.service.js';
import type { ConstantFileService } from '../services/constant-file.service.js';
import type { GoClientFileService } from '../services/go-client-file.service.js';
import type { GoResourceFileService } from '../services/go-resource-file.service.js';
import type { GoRuntimeFilesService } from '../services/go-runtime-files.service.js';
import type { GoShapeFinderService } from '../services/go-shape-finder.service.js';
import type { PaginationFileService } from '../services/pagination-file.service.js';
import type { ModulePathService } from '../services/module-path.service.js';
import type { SharedFileService } from '../services/shared-file.service.js';
import type { SurfaceSelectionService } from '../services/surface-selection.service.js';
import type { V1ResourceFileService } from '../services/v1-resource-file.service.js';

/**
 * The services the Go writer composes.
 */
export interface IGoWriterParts {
  /** Refuses the shapes the writer does not write. */
  goShapeFinderService: GoShapeFinderService;
  /** Resolves the module path and the `go` directive. */
  modulePathService: ModulePathService;
  /** Selects the Go surface. */
  surfaceSelectionService: SurfaceSelectionService;
  /** Warns of the behaviours the writer leaves out. */
  goBehaviourWarningService: GoBehaviourWarningService;
  /** Writes `go.mod`, the version, the aliases and the client slots. */
  goClientFileService: GoClientFileService;
  /** Writes each resource's file on v2. */
  goResourceFileService: GoResourceFileService;
  /** Writes `shared/shared.go` and the root aliases of its types on v2. */
  sharedFileService: SharedFileService;
  /** Writes `shared/constant/constants.go` on v2. */
  constantFileService: ConstantFileService;
  /** Writes the type files on v1. */
  v1ResourceFileService: V1ResourceFileService;
  /** Writes `packages/pagination/pagination.go` on v2. */
  paginationFileService: PaginationFileService;
  /** Ships the runtime. */
  goRuntimeFilesService: GoRuntimeFilesService;
  /** The target's language profile. */
  goLanguageProfile: ILanguageProfile;
}
