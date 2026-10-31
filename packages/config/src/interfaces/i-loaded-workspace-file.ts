import type { IWorkspaceFile } from './i-workspace-file.js';

/**
 * What discovery learned from the workspace file; every field is `null` when there is none.
 */
export interface ILoadedWorkspaceFile {
  /** The file, as a POSIX path. */
  path: string | null;
  /** The keys stainlex reads from it. */
  file: IWorkspaceFile | null;
  /** `generator_version`, read only from `.stainlex/workspace.json`; `null` otherwise. */
  generatorVersion: string | null;
}
