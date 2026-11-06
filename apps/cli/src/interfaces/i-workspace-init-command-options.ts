import type { ITargetOutputPath } from '@stainlex/config';

/**
 * The flags of `stainlex workspace init`, as commander parses them (F42). `--spec` and `--config`
 * are the global flags.
 */
export interface IWorkspaceInitCommandOptions {
  /** Every `--output-path <target>=<dir>`, in order; each directory relative to the current one. */
  outputPath: ITargetOutputPath[];
}
