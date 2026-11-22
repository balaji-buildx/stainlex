/**
 * One `targets.<target>.publish.github.release_assets` entry in its object form: a file attached to
 * each GitHub release (F39 key; the config reference, retrieved 2026-10-28).
 */
export interface IReleaseAssetConfig {
  /** The name the release shows; the file's own name when absent (UNCONFIRMED). */
  readonly name?: string;
  /** The file's path from the repository root. */
  readonly path?: string;
}
