/**
 * A break the owner accepted with a `diagnostics.ignored` entry (F41, task 543), as the commit
 * message needs it. The caller maps each `IAcknowledgedBreak` of `@stainlex/core` to one.
 * `ReleaseBreakDetectionService` also lists a break no entry acknowledges, with a `null` reason, for
 * the release PR (task 578).
 */
export interface IBreakingChangeAcknowledgement {
  /** The break's surface symbol written `<target>:<symbol>`, for example `typescript:Client.messages.create`. */
  readonly symbol: string;
  /** Why the owner accepts it, or `null` when the ignore entry gives no reason or no entry acknowledges it. */
  readonly reason: string | null;
}
