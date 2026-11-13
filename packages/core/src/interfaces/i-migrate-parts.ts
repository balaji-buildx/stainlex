import type { IDiagnosticsModule } from '@stainlex/diagnostics';
import type { IOpenapiModule } from '@stainlex/openapi';
import type { IMigrateModule } from '@stainlex/migrate';
import type { ExtensionScanService } from '@stainlex/sdk-model';

import type { AdoptionInputService } from '../services/adoption-input.service.js';
import type { MigrateWriteService } from '../services/migrate-write.service.js';
import type { BuildService } from '../services/build.service.js';
import type { WorkspaceRelativePathService } from '../services/workspace-relative-path.service.js';

/**
 * The collaborators of `MigrateCommandService`, grouped so the constructor stays within the
 * parameter cap.
 */
export interface IMigrateParts {
  /** Measures `adopt`'s candidate spec and config for the input-pinning ladder. */
  adoptionInputService: AdoptionInputService;
  /** Runs the source stages. */
  buildService: BuildService;
  /** The classification and the report writers. */
  migrateModule: IMigrateModule;
  /** The input hashes of the config and the spec. */
  openapiModule: IOpenapiModule;
  /** The collector factory the classification reports its edition findings to. */
  diagnosticsModule: IDiagnosticsModule;
  /** Lists the extensions the spec uses. */
  extensionScanService: ExtensionScanService;
  /** Applies `--write`'s rewrites to the config file. */
  migrateWriteService: MigrateWriteService;
  /** Makes the workspace's paths relative to its root. */
  workspaceRelativePathService: WorkspaceRelativePathService;
}
