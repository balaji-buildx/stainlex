/**
 * The first argument of a Worker's `scheduled` handler (F48, M16 appendix §A.4, facts G10): the cron trigger that
 * fired. The monitor reads none of it: the run takes its time from `IClock` and selects the due checks itself.
 */
export interface IWorkersScheduledController {
  /** The cron expression that matched, such as `* * * * *`. */
  readonly cron: string;
  /** Always `scheduled`. */
  readonly type: string;
  /** When the trigger was due, in milliseconds since the epoch. */
  readonly scheduledTime: number;
}
