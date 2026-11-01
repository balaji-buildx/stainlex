import type { IConfigModule } from '@stainlex/config';
import type { IDiagnosticsModule } from '@stainlex/diagnostics';
import type { IOpenapiModule } from '@stainlex/openapi';
import type { SdkModelBuilderService } from '@stainlex/sdk-model';

import type { BuildInputService } from '../services/build-input.service.js';
import type { BuildOutcomeService } from '../services/build-outcome.service.js';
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
  /** Builds the path scope of a run and rewrites a thrown failure's paths. */
  workspaceRelativePathService: WorkspaceRelativePathService;
  /** Turns a run's state into its outcome: suppression, `--fail-on` and relative paths. */
  buildOutcomeService: BuildOutcomeService;
  /** Records the files a run reads, for `lint --watch`. */
  buildInputService: BuildInputService;
  /** The running generator's version, which a workspace's `generator_version` must equal. */
  generatorVersion: string;
  /** The targets with a registered writer, in registry order. */
  shippedTargets: readonly string[];
}
