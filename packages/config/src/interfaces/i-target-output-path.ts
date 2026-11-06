/**
 * Where one target's SDK is written, from the workspace file's `targets.<name>.output_path`.
 *
 * @remarks
 * The type holding it says what `outputPath` is relative to: absolute in `IWorkspace`, relative to
 * the request's directory in `IWorkspaceInitRequest`, relative to the root in a reported workspace.
 */
export interface ITargetOutputPath {
  /** The target name, for example `typescript`. */
  target: string;
  /** The output directory, POSIX-separated. */
  outputPath: string;
}
