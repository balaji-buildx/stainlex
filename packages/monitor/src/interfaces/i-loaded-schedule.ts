/** A check's schedule as the runner reads it (appendix 2 §J.1). */
export interface ILoadedSchedule {
  /** From `schedule.every`, in milliseconds; exactly one of `everyMs` and `cron` is non-null. */
  everyMs: number | null;
  /** The five-field cron expression, read in UTC. */
  cron: string | null;
}
