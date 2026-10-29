/**
 * One entry of a workspace file's `targets` map.
 */
export interface IWorkspaceTargetFile {
  /** Where the target's SDK is written, relative to the workspace file. */
  output_path?: string;
}
