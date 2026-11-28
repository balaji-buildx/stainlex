import type { IWrittenTarget } from '@stainlex/core';

/**
 * One written target as `--format json` reports it: its name, output path, file count and the
 * branch it was committed onto, the fields `schema --result` declares. Whether its writer declares
 * check commands is for the text report only.
 */
export interface IJsonWrittenTarget extends Pick<
  IWrittenTarget,
  'target' | 'outputPath' | 'fileCount'
> {
  /**
   * The branch `build --integrate` committed it onto: `generated`, or `codegen/<B>` under
   * `--config-branch` (569-W); `null` for a target written to its output path.
   */
  committedBranch: string | null;
}
