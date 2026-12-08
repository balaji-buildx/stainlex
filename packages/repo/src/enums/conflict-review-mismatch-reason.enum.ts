/**
 * Why the clone's own conflict review branch and `origin`'s cannot be used together (ON-44, ON-48).
 */
export enum ConflictReviewMismatchReason {
  /** They lead back to different opening merges: two different reviews. */
  differentReviews = 'differentReviews',
  /** They lead back to one opening merge, but neither tip contains the other. */
  divergedTips = 'divergedTips',
}
