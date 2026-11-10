import type { IConfigModule } from '@stainlex/config';
import type { IDiagnosticsModule } from '@stainlex/diagnostics';
import type { IOpenapiModule } from '@stainlex/openapi';
import type { SdkModelBuilderService } from '@stainlex/sdk-model';
import type { IWriterKitModule } from '@stainlex/writer-kit';

import type { WorkspaceRelativePathService } from '../services/workspace-relative-path.service.js';
import type { ITargetCheckWiring } from './i-target-check-wiring.js';

/**
 * What every build pipeline shares, whichever writers it builds (ruling ON-22): the source modules,
 * the output writer, the check wiring and the version.
 * Unconfirmed name.
 */
export interface IPipelineParts {
  /** Loads, validates and reports on the config. */
  configModule: IConfigModule;
  /** Loads the spec and locates its nodes. */
  openapiModule: IOpenapiModule;
  /** Collects and formats the diagnostics. */
  diagnosticsModule: IDiagnosticsModule;
  /** Builds the SDK model. */
  sdkModelBuilderService: SdkModelBuilderService;
  /** Writes and commits the output files. */
  writerKitModule: IWriterKitModule;
  /** Runs the check commands and every child process. */
  checkWiring: ITargetCheckWiring;
  /** Builds each run's path scope; shared with the workspace commands. */
  workspaceRelativePathService: WorkspaceRelativePathService;
  /** The stainlex version stamped into the output. */
  generatorVersion: string;
}
