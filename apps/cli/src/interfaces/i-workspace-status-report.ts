import type { ITargetOutputPath } from '@stainlex/config';

/**
 * What `workspace status --format json` prints, and `workspace init --format json` for the file it
 * wrote: the workspace discovery finds (F42).
 *
 * @remarks
 * A document of its own, not the run result: no command ran, so there are no diagnostics or
 * targets written. Keys are written in this order. Every path is relative to the workspace root,
 * POSIX-separated. Its schema is `workspaceStatusSchema`.
 */
export interface IWorkspaceStatusReport {
  /** The workspace file, or `null` when discovery fell back to the current directory. */
  workspaceFile: string | null;
  /** The config file. */
  config: string;
  /** The specs, in order. Empty when none was named or found. */
  specs: readonly string[];
  /** Each target's output path, in the workspace file's order. */
  targets: readonly ITargetOutputPath[];
  /** The pinned `generator_version`, or `null`. */
  generatorVersion: string | null;
}
