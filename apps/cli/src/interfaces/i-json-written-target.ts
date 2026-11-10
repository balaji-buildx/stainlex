import type { IWrittenTarget } from '@stainlex/core';

/**
 * One written target as `--format json` reports it: its name, output path and file count, the fields
 * `schema --result` declares. Whether its writer declares check commands is for the text report
 * only, so the result's schema is unchanged.
 */
export type IJsonWrittenTarget = Pick<IWrittenTarget, 'target' | 'outputPath' | 'fileCount'>;
