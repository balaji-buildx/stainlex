import type { ILanguageProfile } from '@stainlex/writer-kit';

import type { GoBehaviourWarningService } from '../services/go-behaviour-warning.service.js';
import type { GoClientFileService } from '../services/go-client-file.service.js';
import type { GoResourceFileService } from '../services/go-resource-file.service.js';
import type { GoRuntimeFilesService } from '../services/go-runtime-files.service.js';
import type { GoShapeFinderService } from '../services/go-shape-finder.service.js';
import type { ModulePathService } from '../services/module-path.service.js';
import type { SurfaceSelectionService } from '../services/surface-selection.service.js';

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
  /** Writes each resource's file. */
  goResourceFileService: GoResourceFileService;
  /** Ships the runtime. */
  goRuntimeFilesService: GoRuntimeFilesService;
  /** The target's language profile. */
  goLanguageProfile: ILanguageProfile;
}
