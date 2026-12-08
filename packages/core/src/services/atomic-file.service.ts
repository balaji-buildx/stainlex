import { readFileSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';

import type { IIoFailureMapper } from '../interfaces/i-io-failure-mapper.js';

/**
 * Reads and atomically rewrites a text file for the commands that edit the user's config in place
 * (`lint --fix`, `migrate --write`).
 *
 * @remarks
 * Each caller maps an operating-system failure to its own typed exception, so the messages and
 * codes stay the command's. Line endings stay the caller's concern.
 */
export class AtomicFileService {
  /**
   * Reads a file as UTF-8 text.
   *
   * @param path - the file.
   * @param toFailure - builds the exception to throw when the read fails.
   * @returns the text.
   */
  readText(path: string, toFailure: IIoFailureMapper): string {
    try {
      return readFileSync(path, 'utf8');
    } catch (error) {
      throw toFailure('read', this.describe(error));
    }
  }

  /**
   * Writes a temporary file in the file's own directory, with the file's mode, and renames it over
   * the file, so a kill never leaves it truncated. The temporary file is removed on failure.
   *
   * @param path - the existing file to replace.
   * @param text - the new text.
   * @param toFailure - builds the exception to throw when the write fails.
   */
  writeAtomically(path: string, text: string, toFailure: IIoFailureMapper): void {
    const temporaryPath = join(dirname(path), `.${basename(path)}.stainlex.tmp`);
    try {
      writeFileSync(temporaryPath, text, { mode: statSync(path).mode });
      renameSync(temporaryPath, path);
    } catch (error) {
      this.removeQuietly(temporaryPath);
      throw toFailure('write', this.describe(error));
    }
  }

  /** Removes the temporary file; a cleanup failure must not mask the typed exception. */
  private removeQuietly(path: string): void {
    try {
      rmSync(path, { force: true });
    } catch {
      // The write failure is the one to report.
    }
  }

  /** The message of a thrown value. */
  private describe(error: unknown): string {
    return error instanceof Error ? error.message : String(error);
  }
}
