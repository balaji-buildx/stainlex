/**
 * The part of the event that started a release run which release mode reads, named as the pinned
 * OpenAPI description (`github/rest-api-description` at `e4d3628f`) names it: `webhook-push`,
 * `webhook-pull-request-edited` and `webhook-pull-request-closed`. The file is the runner's own, so
 * it is typed rather than validated.
 */
export interface IReleaseEvent {
  /** A pull request event's action, such as `closed` or `edited`; absent on a push. */
  readonly action?: string;
  /** A push's full ref, such as `refs/heads/next`; absent on a pull request event. */
  readonly ref?: string;
  /** What an `edited` event changed. */
  readonly changes?: IReleaseEventChanges;
  /** The pull request of a pull request event; absent on a push. */
  readonly pull_request?: IReleaseEventPullRequest;
}

/** The changes of an `edited` pull request event. */
export interface IReleaseEventChanges {
  /** Present when the title changed. */
  readonly title?: IReleaseEventChange;
}

/** One changed field of an `edited` event. */
export interface IReleaseEventChange {
  /** The value before the edit. */
  readonly from: string;
}

/** The pull request of a pull request event (`pull-request`). */
export interface IReleaseEventPullRequest {
  /** The number shared with issues. */
  readonly number: number;
  /** The title as it is now. */
  readonly title: string;
  /** The description, or `null`. */
  readonly body: string | null;
  /** Whether it was merged. */
  readonly merged?: boolean;
  /** The commit the merge made on the base branch, or `null`. */
  readonly merge_commit_sha: string | null;
  /** The branch brought in. */
  readonly head: IReleaseEventBranch;
  /** The branch merged into. */
  readonly base: IReleaseEventBranch;
}

/** A pull request's head or base branch. */
export interface IReleaseEventBranch {
  /** The branch name. */
  readonly ref: string;
  /** The commit it pointed at. */
  readonly sha: string;
  /** The repository the branch is in: a fork's for a pull request from a fork (`repository`). */
  readonly repo: IReleaseEventRepository;
}

/** The repository a pull request's branch is in, as far as release mode reads it. */
export interface IReleaseEventRepository {
  /** `owner/repo`. */
  readonly full_name: string;
}
