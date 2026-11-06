import type { ITargetOutputPath } from '@stainlex/config';

/**
 * A workspace as `workspace init` and `workspace status` report it: every path relative to the
 * workspace root, POSIX-separated (ruling T2a).
 *
 * @remarks
 * The relative counterpart of `IWorkspace`, whose paths are absolute because stages read files by
 * them. The root itself is not carried: every path here is relative to it.
 */
export interface IRelativeWorkspace {
  /** The workspace file, or `null` when discovery fell back to the current directory. */
  workspaceFilePath: string | null;
  /** The config file. */
  configPath: string;
  /** The specs, in order. Empty when none was named or found. */
  specPaths: readonly string[];
  /** Each target's output path, relative to the root, in the workspace file's order. */
  targetOutputPaths: readonly ITargetOutputPath[];
  /** The pinned generator version, or `null`. */
  generatorVersion: string | null;
}
