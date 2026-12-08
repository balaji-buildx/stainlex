/**
 * What the release PR on the scripted GitHub API looked like after one release run on an adopted
 * repository (task 642).
 */
export interface IReleaseContinuationStage {
  /** What changed on `next` before the run, for a failure message. */
  label: string;
  /** The codes of the run's findings. */
  codes: string[];
  /** The run's typed failure, or `null`. */
  errorMessage: string | null;
  /** The open release pull requests on the forge. */
  openPullTitles: string[];
  /** The version in the open release PR's title, or `null` when none is open. */
  version: string | null;
  /** The root version in `.release-please-manifest.json` on the PR's head branch. */
  headManifestVersion: string | null;
  /**
   * The paths that carry the manifest's version in G0 (the implicit version file and the marked
   * `extra-files`, read from the release config) whose text on the PR's head branch does not hold the
   * PR's version; `null` when no PR head exists.
   */
  headStaleVersionPaths: string[] | null;
  /** The root version in `.release-please-manifest.json` on the release branch. */
  releaseBranchManifestVersion: string;
}
