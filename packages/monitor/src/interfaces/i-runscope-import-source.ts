import type { IRunscopeEnvironment } from './i-runscope-environment.js';
import type { IRunscopeImportSchedule } from './i-runscope-import-schedule.js';
import type { IRunscopeTestExport } from './i-runscope-test-export.js';
import type { IRunscopeUnknownField } from './i-runscope-unknown-field.js';

/**
 * Everything read from Runscope, from files or from a pull, ready to map (F48 appendix F.1 step 1).
 */
export interface IRunscopeImportSource {
  /** The test exports, in file order. */
  tests: IRunscopeTestExport[];
  /** The environments, in file order. */
  environments: IRunscopeEnvironment[];
  /** The schedules, in reading order: each file's, then each pulled test's. */
  schedules: IRunscopeImportSchedule[];
  /** Every key the interfaces do not list, in reading order. The values stay on the parsed records. */
  unknownFields: IRunscopeUnknownField[];
}
