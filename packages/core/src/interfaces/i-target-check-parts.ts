import type { TypeScriptPackageFilesService } from '@stainlex/artefacts';
import type { IMockServer } from '@stainlex/mock-server';
import type { TypeScriptWriter } from '@stainlex/target-typescript';

import type { CheckCommandRunnerService } from '../services/check-command-runner.service.js';
import type { ReadmeBlockCheckService } from '../services/readme-block-check.service.js';

/**
 * The collaborators of a target's checks, grouped so the constructor stays within the parameter cap.
 */
export interface ITargetCheckParts {
  /** The TypeScript writer: the target the M0 check-only configs belong to. */
  typeScriptWriter: TypeScriptWriter;
  /** Writes the TypeScript target's check-only configs. */
  typeScriptPackageFilesService: TypeScriptPackageFilesService;
  /** Runs a target's lint and test commands, and finds their toolchain. */
  checkCommandRunnerService: CheckCommandRunnerService;
  /** Type-checks each README block against the SDK. */
  readmeBlockCheckService: ReadmeBlockCheckService;
  /** Serves the SDK's bundled spec while its tests run. */
  mockServer: IMockServer;
}
