/**
 * How often a check runs (F48, appendix A.1). Exactly one of `every` and `cron` is set.
 */
export interface IMonitorScheduleConfig {
  /** A fixed interval, `/^\d+[mhd]$/`, from `1m` to `1d`. */
  every?: string;
  /** A five-field cron expression. */
  cron?: string;
}
