import type { IConfigLocation } from '@stainlex/diagnostics';

import type { ConfigDiscoveryStep } from '../enums/config-discovery-step.enum.js';
import type { ITargetOutputPath } from './i-target-output-path.js';

/**
 * The inputs of one run, as discovery resolved them.
 *
 * @remarks
 * Every path is absolute and POSIX, because paths are POSIX inside the pipeline and only the file
 * writer converts them for the operating system (conventions §3).
 */
export interface IWorkspace {
  /** The project root: the workspace file's directory (its parent for `.stainlex/` and `.stainless/`), or the start directory when there is none. */
  rootDirectory: string;
  /** The workspace file that was read, or `null` when there is none. */
  workspaceFilePath: string | null;
  /** The hosted project name the workspace file records (`project`), or `null`. Recorded in the migration report and never used (P8). */
  projectName: string | null;
  /** The OpenAPI specs to read, in the order given. Empty when none was named or found. */
  specPaths: readonly string[];
  /** The config file to read. */
  configPath: string;
  /** The rule that matched the config file, named in the migration report. */
  discoveryStep: ConfigDiscoveryStep;
  /** Output directories named by the workspace file, in its source order. */
  targetOutputPaths: readonly ITargetOutputPath[];
  /** The pinned generator version, or `null`. Read only from `.stainlex/workspace.json`. */
  generatorVersion: string | null;
  /** Where the pinned `generator_version` sits, to point a mismatch at it; `null` with no pin. */
  generatorVersionLocation: IConfigLocation | null;
}
