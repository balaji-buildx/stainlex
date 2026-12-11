import type { IRunscopeSchedule } from './i-runscope-schedule.js';
import type { IRunscopeTestExport } from './i-runscope-test-export.js';

/**
 * One Runscope schedule of an import source, with the test it belongs to (F48 task 961, mapping page section 8).
 *
 * @remarks
 * Raw 10 section 1.2 counts schedules per test. A pull reads each test's own schedules; a schedules export file names
 * no test (`shape:schedules`, UNCONFIRMED), so its schedules belong to every test of the import.
 */
export interface IRunscopeImportSchedule {
  /** The schedule as read. */
  schedule: IRunscopeSchedule;
  /** The test the schedule belongs to; `null` for a schedule read from a file, which applies to every test. */
  test: IRunscopeTestExport | null;
}
