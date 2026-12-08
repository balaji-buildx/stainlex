/**
 * A scripted Stainless-shaped SDK repository that `stainlex adopt` runs on end to end.
 */
export interface IAdoptableRepository {
  /** The user's working clone, whose `origin` is the mirror. */
  readonly workingPath: string;
  /** The bare mirror, which refuses non-fast-forward updates: the remote `--push` writes to. */
  readonly mirrorPath: string;
  /** Where stainlex runs, outside the repository; the scratch clone goes under it. */
  readonly startDirectory: string;
}
