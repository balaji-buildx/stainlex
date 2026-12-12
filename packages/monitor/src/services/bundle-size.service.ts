import { readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';

/**
 * Measures what a bundle will hold before any of it is written (F48, M16 design §6 step 6), so a bundle over its
 * runner's limit is refused with nothing written.
 *
 * @remarks
 * The seam the size refusals are tested through: a spec passes a subclass that reports a size, rather than building a
 * 250 MiB bundle.
 */
export class BundleSizeService {
  /**
   * Sums the bytes of files on disk.
   *
   * @param paths - files, or directories whose every regular file is counted, at any depth.
   * @returns the total size in bytes, unzipped.
   */
  measurePaths(paths: readonly string[]): number {
    return paths.reduce((total, path) => total + this.measurePath(path), 0);
  }

  /**
   * Sums the UTF-8 bytes of texts the bundle will write.
   *
   * @param texts - the texts.
   * @returns the total size in bytes.
   */
  measureTexts(texts: readonly string[]): number {
    const encoder = new TextEncoder();
    return texts.reduce((total, text) => total + encoder.encode(text).byteLength, 0);
  }

  /** The size of one file, or of every regular file under a directory. */
  private measurePath(path: string): number {
    const stats = statSync(path);
    if (!stats.isDirectory()) {
      return stats.size;
    }
    return readdirSync(path, { recursive: true, withFileTypes: true })
      .filter((entry) => entry.isFile())
      .reduce((total, entry) => total + statSync(join(entry.parentPath, entry.name)).size, 0);
  }
}
