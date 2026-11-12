/**
 * What a caller asks a forge to open or change: a review request (a pull or merge request) from
 * one branch into another.
 */
export interface IReviewRequestDraft {
  /** The branch the request brings in. */
  readonly head: string;
  /** The branch the request merges into. */
  readonly base: string;
  /** The request's title. */
  readonly title: string;
  /** The request's body, in Markdown. */
  readonly body: string;
}
