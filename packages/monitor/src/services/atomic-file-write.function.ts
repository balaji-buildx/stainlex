import { createWriteStream } from 'node:fs';
import { mkdir, rename, rm } from 'node:fs/promises';
import { dirname } from 'node:path';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';

/**
 * Writes a file so a crash or a failed write never leaves half of it: the text is streamed to `<path>.tmp`, then
 * renamed over the file. The one write the state file, the health file and the run reports share.
 *
 * @param path - the file; its directory is created when missing.
 * @param chunks - the file's text, in order, written as UTF-8.
 * @returns once the file is in place; rejects with the file system's error when it cannot be written, after removing
 *   the temporary file.
 */
export async function writeFileAtomically(path: string, chunks: Iterable<string>): Promise<void> {
  const temporaryPath = `${path}.tmp`;
  try {
    await mkdir(dirname(path), { recursive: true });
    await pipeline(Readable.from(chunks), createWriteStream(temporaryPath, { encoding: 'utf8' }));
    await rename(temporaryPath, path);
  } catch (error) {
    await rm(temporaryPath, { force: true });
    throw error;
  }
}
