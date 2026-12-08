/**
 * The files one test SDK language writes on `generated`, and the release type its
 * `release-please-config.json` names.
 */
export interface IStainlessSdkFiles {
  /** The `release-type` of `release-please-config.json`: `node` or `go` (release workflow observed §2). */
  readonly releaseType: string;
  /** The file each generated commit rewrites with its own revision number. */
  readonly revisionPath: string;
  /**
   * Writes the revision file of one generated commit.
   *
   * @param index - the commit's position, the root being 0.
   * @returns the file's content.
   */
  readonly renderRevision: (index: number) => string;
  /** Each further file's path and content, committed on `generated`'s root commit only. */
  readonly surfaceFiles: ReadonlyArray<readonly [string, string]>;
}
