import type { ReviewRequestState } from '../enums/review-request-state.enum.js';
import type { IReviewRequestDraft } from './i-review-request-draft.js';

/**
 * A review request as a host holds it: the draft that opened it, plus the host's handle for it.
 */
export interface IReviewRequest extends IReviewRequestDraft {
  /** The host's identifier for the request, stable for the request's life. */
  readonly id: string;
  /** Where a person opens the request, or `null` when the host has no web page (a local host). */
  readonly url: string | null;
  /**
   * The user names the request currently asks to review, in the host's order; empty on a host with
   * no forge. A forge may drop a name once that person has reviewed (GitHub's `requested_reviewers`).
   */
  readonly reviewers: readonly string[];
  /** Whether the request is open, closed without merging, or merged. */
  readonly state: ReviewRequestState;
  /**
   * The commit the request's head branch points at: for an open request its current tip, for a
   * closed or merged one the tip it last had. `null` when the host does not know it (a local host).
   */
  readonly headCommit: string | null;
  /**
   * When the request was opened, as the host records it (GitHub's and GitLab's `created_at`);
   * `null` when the host records no such time (a local host). `adopt` ages open release PRs by it.
   */
  readonly createdAt: Date | null;
}
