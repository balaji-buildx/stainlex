import type { IDatedCommit } from '@stainlex/repo';

import type { IConfigWorkspacePaths } from './i-config-workspace-paths.js';

/**
 * The one config-repo commit in G0's window (rung 4), with the inputs the workspace file names.
 */
export interface IPairedConfigCommit {
  /** The commit, dated. */
  commit: IDatedCommit;
  /** Its workspace file's `stainless_config` and `openapi_spec`, from the repository root. */
  paths: IConfigWorkspacePaths;
}
