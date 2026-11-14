/**
 * The part of a push event's payload that the loop guard reads (GitHub's `push` event payload; the
 * field names are not a pinned read, so UNCONFIRMED). The file is the runner's own, so it is typed
 * rather than validated.
 */
export interface IPushEvent {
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
