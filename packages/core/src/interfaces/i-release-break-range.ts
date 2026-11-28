/** Where `release status` looks for breaks: the repository and the last release's tag. */
export interface IReleaseBreakRange {
  /** The repository's root. */
  readonly repositoryPath: string;
  /** The tag of the manifest's version (`v1.3.0`), or `null` before a first release. */
  readonly baseRevision: string | null;
}
