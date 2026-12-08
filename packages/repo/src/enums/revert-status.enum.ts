/**
 * How `GitRepositoryService.revertCommit` ended.
 */
export enum RevertStatus {
  /** The inverse was committed on the branch. */
  reverted = 'reverted',
  /** The inverse conflicts with what the branch holds now; nothing was committed. */
  conflicted = 'conflicted',
  /** The branch already lacks the commit's change, so the inverse is empty; nothing was committed. */
  nothingToRevert = 'nothingToRevert',
}
