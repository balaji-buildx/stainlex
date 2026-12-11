/**
 * Which attempt of a check is starting and when the check must end (F48, design §5 step 5).
 */
export interface ICheckAttemptPlan {
  /** The attempt number, 1 for the first. */
  attempt: number;
  /** The check's deadline on the monotonic clock, in milliseconds. */
  deadlineMs: number;
}
