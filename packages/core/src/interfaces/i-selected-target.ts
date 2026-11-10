import type { IWriterArtefacts } from './i-writer-artefacts.js';

/**
 * A target the build will write: enabled in the config, not skipped, and shipped.
 */
export interface ISelectedTarget extends IWriterArtefacts {
  /** Where it is written, absolute and POSIX. */
  outputPath: string;
}
