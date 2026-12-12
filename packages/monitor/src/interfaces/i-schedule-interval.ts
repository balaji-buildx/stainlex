/**
 * The schedule interval one check has, as `ScheduleService.intervalMs` derives it (F48, appendix 2 §J.3).
 *
 * @remarks
 * A check with no schedule has no entry, and so never misses a run.
 */
export interface IScheduleInterval {
  /** The check's name. */
  checkName: string;
  /** `every`'s value, or for cron the gap between the first two fire times after the last run, in milliseconds. */
  intervalMs: number;
}
