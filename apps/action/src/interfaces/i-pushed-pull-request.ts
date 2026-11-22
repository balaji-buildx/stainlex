import type { IMergedPullRequest } from './i-merged-pull-request.js';

/**
 * A merged pull request whose merge a push carried (M6 task 589), previewed or not: push mode
 * counts every one, so a merge without a preview is never folded into another's.
 */
export interface IPushedPullRequest extends IMergedPullRequest {
  /** Whether it holds the preview comment the preview comment's author wrote. */
  isPreviewed: boolean;
}
