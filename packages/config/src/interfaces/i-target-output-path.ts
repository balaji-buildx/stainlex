/**
 * Where one target's SDK is written, from the workspace file's `targets.<name>.output_path`.
 */
export interface ITargetOutputPath {
  /** The target name, for example `typescript`. */
  target: string;
  /** Absolute POSIX path, resolved against the workspace file's directory. */
  outputPath: string;
}
