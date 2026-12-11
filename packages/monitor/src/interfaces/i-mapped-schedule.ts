import type { IMonitorScheduleConfig } from './i-monitor-schedule-config.js';

/** A Runscope schedule mapped to a check's `schedule` and `environment` (mapping page section 8). */
export interface IMappedSchedule {
  /** The check's `schedule`: exactly one of `every` and `cron`. */
  schedule: IMonitorScheduleConfig;
  /** The check's `environment`: the name of the schedule's environment, or `null` when it names none found. */
  environment: string | null;
}
