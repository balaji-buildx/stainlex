import type { IRunscopeEnvironment } from './i-runscope-environment.js';
import type { IRunscopeSchedule } from './i-runscope-schedule.js';
import type { IRunscopeTestExport } from './i-runscope-test-export.js';

/** Everything one Runscope bucket export directory holds (F48 task 960, spec-support pipeline). */
export interface IRunscopeBucketExports {
  /** The bucket's test exports. */
  tests: IRunscopeTestExport[];
  /** Its environment exports. */
  environments: IRunscopeEnvironment[];
  /** Its schedules; empty when the bucket has none. */
  schedules: IRunscopeSchedule[];
}
