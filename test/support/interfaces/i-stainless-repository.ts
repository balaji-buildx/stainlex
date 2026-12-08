/**
 * The local repository `buildStainlessRepository` made, as two directories of the same history.
 */
export interface IStainlessRepository {
  /** The working clone the history was written in; its checked-out branch is the integrated one. */
  readonly workingPath: string;
  /** A `git clone --mirror` of it: a bare repository, the shape an exported mirror has (X6). */
  readonly mirrorPath: string;
  /** The tip of `generated`, or `null` when the repository has no such branch. */
  readonly generatedTip: string | null;
  /** The tip of the integrated branch. */
  readonly integratedTip: string;
}
