import type { IMappedSchedule } from './i-mapped-schedule.js';
import type { IRunscopeTestExport } from './i-runscope-test-export.js';

/**
 * One Runscope schedule of an import that can be written, mapped once for the whole bucket (F48 task 961, mapping
 * page section 8).
 */
export interface IMappedBucketSchedule {
  /** The test it belongs to; `null` for a schedule read from a file, which applies to every test. */
  test: IRunscopeTestExport | null;
  /** The check's `schedule` and the environment the schedule names. */
  mapped: IMappedSchedule;
  /** Its place in the import source, `/schedules/<index>`, for the report. */
  sourcePath: string;
}
