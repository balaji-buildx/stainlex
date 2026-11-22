import type { IReviewComment } from '../interfaces/i-review-comment.js';
import type { IReviewRequest } from '../interfaces/i-review-request.js';
import type { IReviewRequestDraft } from '../interfaces/i-review-request-draft.js';

/**
 * The part of a forge that holds review requests (pull and merge requests) and their one marked
 * comment (F37, F40).
 *
 * @remarks
 * Implemented by `LocalGitHost` for a laptop with no forge, by the GitHub and GitLab adapters, and by the
 * scripted GitHub fake's client side. No method moves, forces or deletes a branch, closing a request
 * included: the branches are
 * the caller's, and a host only talks about them.
 */
export interface IReviewRequestHost {
  /**
   * Finds the open review request from one branch into another.
   *
   * @param head - the branch the request brings in.
   * @param base - the branch the request merges into.
   * @returns the open request, or `null` when there is none.
   */
  findReviewRequest(head: string, base: string): Promise<IReviewRequest | null>;

  /**
   * Lists every review request from a branch, open, closed or merged, so a caller can tell a change
   * that was never proposed from one that was proposed and then rejected or merged.
   *
   * @param head - the branch the requests bring in: a branch of this repository, or
   *   `<owner>:<branch>` for a fork's branch. Only the GitHub host reads the second form (its
   *   `pulls/list` `head` filter is `user:ref-name`, pinned description `e4d3628f`); git forbids `:`
   *   in a branch name, so the two forms never collide, and another host finds nothing for it.
   * @returns the requests, in the host's order; empty when the branch never had one.
   */
  listReviewRequests(head: string): Promise<readonly IReviewRequest[]>;

  /**
   * Opens a review request.
   *
   * @param request - the request to open.
   * @returns the request as the host now holds it.
   */
  openReviewRequest(request: IReviewRequestDraft): Promise<IReviewRequest>;

  /**
   * Replaces an open request's title and body; its branches do not change.
   *
   * @param id - the request's identifier, as `openReviewRequest` returned it.
   * @param draft - the new title and body (its branches are ignored).
   * @returns the request after the update.
   */
  updateReviewRequest(id: string, draft: IReviewRequestDraft): Promise<IReviewRequest>;

  /**
   * Closes an open request without merging it; its branches are left as they are.
   *
   * @param id - the request's identifier, as `openReviewRequest` returned it.
   * @returns the request after it was closed.
   */
  closeReviewRequest(id: string): Promise<IReviewRequest>;

  /**
   * Asks people to review an open request.
   *
   * @param id - the request's identifier.
   * @param reviewers - the user names to ask, as the host knows them.
   */
  requestReviewers(id: string, reviewers: readonly string[]): Promise<void>;

  /**
   * Creates the comment a marker names, or replaces its body in place, so a request holds one
   * comment per marker however often this is called.
   *
   * @param id - the request's identifier.
   * @param marker - the text that names the comment across calls.
   * @param body - the comment's body.
   * @returns the comment as the host now holds it.
   */
  upsertComment(id: string, marker: string, body: string): Promise<IReviewComment>;

  /**
   * Reads back the comment a marker names, as it stands now, after any edit a person made on the
   * forge (the action's `merge` mode reads the edited commit messages this way, M6 task 590).
   *
   * @param id - the request's identifier.
   * @param marker - the text that names the comment, as `upsertComment` was given it.
   * @returns the comment, its body without the marker line `upsertComment` adds; or `null` when the
   *   request holds no comment with that marker.
   */
  findComment(id: string, marker: string): Promise<IReviewComment | null>;
}
