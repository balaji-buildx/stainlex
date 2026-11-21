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
  /**
   * The pull request's number, which is also its issue number for comments. Read by the `merge`
   * mode on a `closed` event (task 590; that event's schema is not pinned, so UNCONFIRMED).
   */
  number?: number;
  /** Whether it was merged; a pull request closed without merging is `false` (task 590, UNCONFIRMED). */
  merged?: boolean;
  /** The commit the merge made on the base branch (task 590, UNCONFIRMED). */
  merge_commit_sha?: string | null;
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
