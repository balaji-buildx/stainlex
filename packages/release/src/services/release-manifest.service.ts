import { ReleaseFileInvalidException } from '../exceptions/release-file-invalid.exception.js';
import type { IManifestEntry, IReleaseManifest } from '../interfaces/i-release-manifest.js';
import type { ReleaseJsonService } from './release-json.service.js';

/**
 * Reads and writes `.release-please-manifest.json`: an object from package path to current version.
 *
 * @remarks
 * A single-package repository has one entry, `".": "<version>"` (release workflow observed, §2). The
 * entries keep file order and the file keeps its indentation and trailing newline, so a read followed
 * by a write is byte-identical. The pinned SDKs differ on the trailing newline (`knock-go` and
 * `isaacus-typescript` have one, `hypeman-go` none), so it is kept, never normalised.
 */
export class ReleaseManifestService {
  /**
   * @param json - reads and writes the JSON layout.
   */
  constructor(private readonly json: ReleaseJsonService) {}

  /**
   * Reads a manifest.
   *
   * @param text - the file's content.
   * @param file - the file's path, named in errors.
   * @returns the entries in file order and the file's layout.
   * @throws ReleaseFileInvalidException when the text is not a JSON object or a version is not a string.
   */
  read(text: string, file: string): IReleaseManifest {
    const root = this.json.parseObject(text, file);
    const entries = Object.entries(root).map(([path, version]): IManifestEntry => {
      if (typeof version !== 'string') {
        throw new ReleaseFileInvalidException(file, `the version of '${path}' is not a string`);
      }
      return { path, version };
    });
    return { entries, format: this.json.detectFormat(text) };
  }

  /**
   * Writes a manifest in its own layout.
   *
   * @param manifest - what {@link read} or {@link withVersion} returned.
   * @returns the file's content.
   */
  write(manifest: IReleaseManifest): string {
    return this.json.stringify(
      Object.fromEntries(manifest.entries.map((entry) => [entry.path, entry.version])),
      manifest.format,
    );
  }

  /**
   * Looks up a package's current version.
   *
   * @param manifest - the manifest.
   * @param path - the package path, `.` for the root package.
   * @returns the version, or `null` when the manifest has no such package.
   */
  findVersion(manifest: IReleaseManifest, path: string): string | null {
    return manifest.entries.find((entry) => entry.path === path)?.version ?? null;
  }

  /**
   * Sets a package's version, keeping every other entry and its position.
   *
   * @param manifest - the manifest.
   * @param path - the package path, `.` for the root package.
   * @param version - the new version; the package is appended when the manifest has none.
   * @returns a new manifest.
   */
  withVersion(manifest: IReleaseManifest, path: string, version: string): IReleaseManifest {
    const isPresent = manifest.entries.some((entry) => entry.path === path);
    const entries = isPresent
      ? manifest.entries.map((entry) => (entry.path === path ? { path, version } : entry))
      : [...manifest.entries, { path, version }];
    return { entries, format: manifest.format };
  }
}
