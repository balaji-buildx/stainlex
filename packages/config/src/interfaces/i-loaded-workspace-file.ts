import type { IConfigLocation } from '@stainlex/diagnostics';

import type { IWorkspaceFile } from './i-workspace-file.js';

/**
 * What discovery learned from the workspace file; every field is `null` when there is none.
 *
 * @remarks
 * A result of `null`s rather than a `null` result keeps discovery free of optional chaining. The
 * paths here are absolute; the findings the reader raised already show them relative to
 * `rootDirectory`.
 */
export interface ILoadedWorkspaceFile {
  /** The file, as an absolute POSIX path. */
  path: string | null;
  /** The project root: the file's directory, or its parent for `.stainlex/` and `.stainless/`. */
  rootDirectory: string | null;
  /** The keys stainlex reads from it. */
  file: IWorkspaceFile | null;
  /** `generator_version`, read only from `.stainlex/workspace.json`; `null` otherwise. */
  generatorVersion: string | null;
  /** Where `generator_version` sits, relative to the project root; `null` when it is not read. */
  generatorVersionLocation: IConfigLocation | null;
}
