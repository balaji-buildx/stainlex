/**
 * A workspace file located by walking up from the start directory.
 *
 * @remarks
 * Internal to the workspace-file reader. Both paths are operating-system paths, because the reader
 * reads one of them and converts both to root-relative POSIX paths for its findings.
 */
export interface IFoundWorkspaceFile {
  /** The file that wins, as an operating-system path. */
  path: string;
  /** The `.stainless/workspace.json` it won over in the same directory, or `null`. */
  shadowedPath: string | null;
}
