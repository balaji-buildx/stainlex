import type { IActionInputs } from './i-action-inputs.js';
import type { IActionModeOutcome } from './i-action-mode-outcome.js';
import type { IMergedPullRequest } from './i-merged-pull-request.js';

/**
 * The `merge` mode as push mode hands it a merged pull request (F40 "Merge"; M6 task 589, fix round
 * 2): push mode found the pull request from the pushed commit, so `merge` takes it from here rather
 * than from a `pull_request` event (task 590 implements it).
 */
export interface IMergedPullRequestRunner {
  /**
   * Rebuilds at the merge commit and integrates with the commit messages edited in the pull
   * request's preview comment.
   *
   * @param inputs - the action's inputs, `github_token` included.
   * @param environment - the process environment.
   * @param pullRequest - the merged pull request and the commit its merge made, which was pushed.
   * @returns the diagnostics, and the failure when the run stopped on one.
   */
  runMerged(
    inputs: IActionInputs,
    environment: NodeJS.ProcessEnv,
    pullRequest: IMergedPullRequest,
  ): Promise<IActionModeOutcome>;
}
