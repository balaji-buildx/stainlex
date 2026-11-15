/**
 * The part of a `pull_request` event's payload that the merge mode reads (GitHub's webhook events
 * and payloads reference, `pull_request` with the `closed` action; the field names are not a pinned
 * read, so UNCONFIRMED). The file is the runner's own, so it is typed rather than validated.
 */
export interface IPullRequestEvent {
  /** The pull request; absent on any other event. */
  pull_request?: IPullRequestEventPullRequest | null;
}

/**
 * The pull request of a `pull_request` event.
 */
export interface IPullRequestEventPullRequest {
  /** The pull request's number, which is also its issue number for comments. */
  number?: number;
  /** Whether it was merged; a pull request closed without merging is `false`. */
  merged?: boolean;
  /** The commit the merge made on the base branch (a merge, squash or rebase commit). */
  merge_commit_sha?: string | null;
}
