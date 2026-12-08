import type { IDiagnosticsModule } from '@stainlex/diagnostics';
import type { SdkModelDiffService } from '@stainlex/sdk-model';

import type { DiffSideBuildService } from '../services/diff-side-build.service.js';
import type { DiffSurfaceService } from '../services/diff-surface.service.js';
import type { WorkspaceRelativePathService } from '../services/workspace-relative-path.service.js';

/**
 * The collaborators of `DiffService`, grouped so the constructor stays within the parameter cap.
 */
export interface IDiffParts {
  /** Builds each side. */
  diffSideBuildService: DiffSideBuildService;
  /** Compares the two sides' surfaces and runs the compile check. */
  diffSurfaceService: DiffSurfaceService;
  /** Diffs the two SDK models. */
  sdkModelDiffService: SdkModelDiffService;
  /** The collector factory, the suppression service and the `--fail-on` policy. */
  diagnosticsModule: IDiagnosticsModule;
  /** Makes the reported paths relative to the head's workspace root. */
  workspaceRelativePathService: WorkspaceRelativePathService;
}
