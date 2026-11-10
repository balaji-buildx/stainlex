import type { IScratchFile } from './i-scratch-file.js';

/**
 * Builds the check-only config files of a scratch check: what a target's checks read to find their
 * toolchain by absolute path, held outside the SDK's tree (F20, ruling G42).
 *
 * @param sdkPath - the scratch directory, which holds the new output with the baseline tests laid over it.
 * @param configDirectory - the directory the files are written to, which the commands run in.
 * @returns the files, with paths relative to `configDirectory`; none when the checks run in `sdkPath`.
 */
export type IScratchConfigBuilder = (
  sdkPath: string,
  configDirectory: string,
) => readonly IScratchFile[];
