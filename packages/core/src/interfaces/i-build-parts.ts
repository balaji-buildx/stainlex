import type { IConfigModule } from '@stainlex/config';
import type { IDiagnosticsModule } from '@stainlex/diagnostics';
import type { IOpenapiModule } from '@stainlex/openapi';
import type { SdkModelBuilderService } from '@stainlex/sdk-model';

import type { TargetBuildService } from '../services/target-build.service.js';
import type { WorkspaceRelativePathService } from '../services/workspace-relative-path.service.js';

/**
 * The collaborators of `BuildService`, grouped so the constructor stays within the parameter cap.
 */
export interface IBuildParts {
  /** The collector factory and the `--fail-on` policy. */
  diagnosticsModule: IDiagnosticsModule;
  /** Discovery, loading, validation, editions and the unhonoured-key report. */
  configModule: IConfigModule;
  /** The spec loader. */
  openapiModule: IOpenapiModule;
  /** Builds the SDK model. */
  sdkModelBuilderService: SdkModelBuilderService;
  /** Writes and checks each target. */
  targetBuildService: TargetBuildService;
  /** Makes the reported paths relative to the workspace root. */
  workspaceRelativePathService: WorkspaceRelativePathService;
  /** The running generator's version, which a workspace's `generator_version` must equal. */
  generatorVersion: string;
  /** The targets with a registered writer, in registry order. */
  shippedTargets: readonly string[];
}
