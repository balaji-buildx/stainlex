/**
 * Where a review request (a pull or merge request) stands on its forge.
 */
export enum ReviewRequestState {
  /** Awaiting review or merge. */
  open = 'open',
  /** Closed without merging: the change was rejected or withdrawn. */
  closed = 'closed',
  /** Merged into its base branch. */
  merged = 'merged',
}
