import type { IOutputFile } from './i-output-file.js';

/**
 * A target's files, written to a temporary sibling of its output path and not yet committed.
 *
 * @remarks
 * Returned by `OutputFileWriterService.prepare`, and handed back to `commit` or `discard`. The
 * caller may run commands inside `temporaryPath` in between, such as the target's lint and test
 * steps; nothing they leave behind is committed.
 */
export interface IPreparedOutput {
  /** The output path as the caller gave it, for messages. */
  outputPath: string;
  /** The absolute output path the files are committed to. */
  rootPath: string;
  /** The temporary directory holding the files, a sibling of the output path. */
  temporaryPath: string;
  /** Where the previous output waits while the new one is swapped in. */
  backupPath: string;
  /** The files written, normalised and in code-unit path order: exactly what `commit` keeps. */
  files: readonly IOutputFile[];
}
