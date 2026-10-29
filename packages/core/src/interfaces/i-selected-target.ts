import type { ITargetWriter } from '@stainlex/writer-kit';

/**
 * A target the build will write: enabled in the config, not skipped, and shipped.
 */
export interface ISelectedTarget {
  /** The target's registered writer. */
  writer: ITargetWriter;
  /** Where it is written, absolute and POSIX. */
  outputPath: string;
}
