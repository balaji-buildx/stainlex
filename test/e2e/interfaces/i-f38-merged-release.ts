/** A release PR merged into `main` in the F38 suite's SDK repository (task 578). */
export interface IF38MergedRelease {
  /** The merge commit, the one the release tag points at. */
  readonly commit: string;
  /** `CHANGELOG.md` as the merge commit holds it, whose section the release notes are. */
  readonly changelog: string;
}
