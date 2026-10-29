import type { ITargetOutputPath } from './i-target-output-path.js';

/**
 * The inputs of one run, as discovery resolved them.
 *
 * @remarks
 * Every path is absolute and POSIX, because paths are POSIX inside the pipeline and only the file
 * writer converts them for the operating system (conventions §3).
 */
export interface IWorkspace {
  /** The directory holding the workspace file, or the start directory when there is none. */
  rootDirectory: string;
  /** The OpenAPI specs to read, in the order given. Empty when none was named or found. */
  specPaths: readonly string[];
  /** The config file to read. */
  configPath: string;
  /** Output directories named by the workspace file, in its source order. */
  targetOutputPaths: readonly ITargetOutputPath[];
}
