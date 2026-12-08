/**
 * The one comment a marker names on a review request.
 */
export interface IReviewComment {
  /** The host's identifier for the comment. */
  readonly id: string;
  /** The marker that names the comment; one request holds at most one comment per marker. */
  readonly marker: string;
  /** The comment's body, in Markdown. */
  readonly body: string;
}
