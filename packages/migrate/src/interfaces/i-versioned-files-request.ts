/**
 * What `AdoptionReleasePathService` rewrites the version in one tree's files from.
 */
export interface IVersionedFilesRequest {
  /** N0's `release-please-config.json`. */
  configText: string;
  /** The manifest's root version. */
  version: string;
  /** The repository's tracked files at G0, which `version.py` is searched for among. */
  trackedFiles: readonly string[];
}
