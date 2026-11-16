import type { IMergedPullRequest } from './i-merged-pull-request.js';

/**
 * What push mode found in one push (M6 task 589): the pushed tip and the merged, previewed pull
 * requests whose merges the push carried.
 */
export interface IPushedMerges {
  /** The commit at the tip of the pushed branch (`after`). */
  after: string;
  /** The pull requests, in the push's commit order, each with the commit its merge made. */
  pullRequests: readonly IMergedPullRequest[];
}
