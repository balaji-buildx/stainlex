import type { IDatedCommit } from '@stainlex/repo';

import type { IConfigWorkspacePaths } from './i-config-workspace-paths.js';

/**
 * What rung 4 reads from the config repository's copy: the inputs, and the commits that changed
 * them in G0's window.
 */
export interface IConfigWindow {
  /** The inputs the workspace file names. */
  paths: IConfigWorkspacePaths;
  /** The config commits that changed them between the generated commit before G0 and G0, newest first. */
  commits: readonly IDatedCommit[];
  /** G0, dated. */
  generatedTip: IDatedCommit;
}
