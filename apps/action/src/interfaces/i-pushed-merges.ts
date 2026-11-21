import type { IPushedPullRequest } from './i-pushed-pull-request.js';

/**
 * What push mode found in one push (M6 task 589): the pushed tip and every merged pull request into
 * the pushed branch whose merge the push carried, previewed or not.
 */
export interface IPushedMerges {
  /** The commit at the tip of the pushed branch (`after`). */
  after: string;
  /** The pull requests, in the push's commit order, each with the commit its merge made. */
  pullRequests: readonly IPushedPullRequest[];
}
