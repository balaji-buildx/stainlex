import type { IReleaseFileFormat } from './i-release-file-format.js';

/** One entry of `.release-please-manifest.json`: a package path and its current version. */
export interface IManifestEntry {
  /** The package path; `.` for the root package of a single-package repository. */
  readonly path: string;
  /** The package's current version, as written. */
  readonly version: string;
}

/**
 * `.release-please-manifest.json`: an object from package path to version (release workflow
 * observed, §2). The entries keep file order so a read followed by a write is byte-identical.
 */
export interface IReleaseManifest {
  /** The entries, in file order. */
  readonly entries: readonly IManifestEntry[];
  /** The file's indentation and trailing newline, kept for the write. */
  readonly format: IReleaseFileFormat;
}
