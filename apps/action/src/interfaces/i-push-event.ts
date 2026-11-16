/**
 * The part of a push event's payload that the loop guard and push mode read (GitHub's `push` event
 * payload). `ref` and `after` are typed from the pinned `webhook-push` schema (REST description
 * `e4d3628f`); `head_commit`'s fields are not a pinned read, so UNCONFIRMED. The file is the
 * runner's own, so it is typed rather than validated.
 */
export interface IPushEvent {
  /** The full ref that was pushed, such as `refs/heads/main`; absent when no push started the run. */
  ref?: string;
  /** The commit at the tip of `ref` after the push; absent when no push started the run. */
  after?: string;
  /**
   * The commits the push carried, between `before` and `after`, at most 2048 (pinned
   * `webhook-push`); their order, oldest first, is UNCONFIRMED. Absent when no push started the run.
   */
  commits?: readonly IPushEventCommit[];
  /** The commit at the tip of the push; absent for a run that no push started. */
  head_commit?: IPushEventHeadCommit | null;
}

/**
 * The head commit of a push event.
 */
export interface IPushEventHeadCommit {
  /** The commit's full message, trailers included. */
  message?: string;
}

/**
 * One commit a push carried (pinned `webhook-push` `commits[]`).
 */
export interface IPushEventCommit {
  /** The commit's SHA. */
  id: string;
}
