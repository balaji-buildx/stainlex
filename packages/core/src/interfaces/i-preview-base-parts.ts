import type { IConfigModule } from '@stainlex/config';
import type { IDiagnosticsModule } from '@stainlex/diagnostics';
import type { GitRepositoryService } from '@stainlex/repo';

/**
 * The collaborators of `PreviewBaseService`, grouped so the constructor stays within the parameter
 * cap.
 */
export interface IPreviewBaseParts {
  /** Finds the repository root and the merge base. */
  git: GitRepositoryService;
  /** Discovers, loads and validates the config. */
  configModule: IConfigModule;
  /** The collector factory the config's discovery and validation record into. */
  diagnosticsModule: IDiagnosticsModule;
}
