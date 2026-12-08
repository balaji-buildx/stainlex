/**
 * What `AdoptionReleasePathService` writes one tree's release-managed paths from.
 */
export interface IReleaseTreeSource {
  /** The `.release-please-manifest.json` to write, or `null` when there is none. */
  manifestText: string | null;
  /** N0's `release-please-config.json`, or `null` when it has none. */
  configText: string | null;
  /** The repository's tracked files at G0, which `version.py` is searched for among. */
  trackedFiles: readonly string[];
}
