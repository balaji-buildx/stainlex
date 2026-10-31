/**
 * A workspace file located by walking up from the start directory.
 */
export interface IFoundWorkspaceFile {
  /** The file that wins, as an operating-system path. */
  path: string;
  /** The `.stainless/workspace.json` it won over in the same directory, or `null`. */
  shadowedPath: string | null;
}
