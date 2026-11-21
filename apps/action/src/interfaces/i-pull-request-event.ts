/**
 * The part of a `pull_request` event's payload that the preview mode reads to tell a fork's pull
 * request from one in the same repository (M6 task 589).
 *
 * @remarks
 * The field names follow the webhook schema `webhook-pull-request-synchronize` in GitHub's OpenAPI
 * description, pinned at `github/rest-api-description` commit `e4d3628f` (retrieved 2026-11-12).
 * The file is the runner's own, so it is typed rather than validated. `pull_request` is optional
 * because a run that no pull request started has none.
 */
export interface IPullRequestEvent {
  /** The pull request; absent for a run that no pull request started. */
  pull_request?: IPullRequestEventPull;
}

/**
 * The pull request.
 */
export interface IPullRequestEventPull {
  /** The branch it brings in, and the repository that holds it. */
  head: IPullRequestEventBranch;
  /** The branch it merges into, and the repository that holds it. */
  base: IPullRequestEventBranch;
}

/**
 * One side of the pull request.
 */
export interface IPullRequestEventBranch {
  /** The repository that holds the branch. */
  repo: IPullRequestEventRepository;
}

/**
 * A repository, as the pull request event names it.
 */
export interface IPullRequestEventRepository {
  /** `owner/name`. */
  full_name: string;
}
