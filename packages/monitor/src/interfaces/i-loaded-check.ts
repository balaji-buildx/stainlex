import type { IParsedYaml } from '@stainlex/source-positions';

import type { ILoadedSchedule } from './i-loaded-schedule.js';
import type { ILoadedStep } from './i-loaded-step.js';
import type { IMonitorCheckFile } from './i-monitor-check-file.js';

/** A check file that loaded without an Error (appendix 2 §J.1). */
export interface ILoadedCheck {
  /** The schema-validated document (appendix A.1). */
  file: IMonitorCheckFile;
  /** The check file's path; it becomes the `file` of the check's result. */
  path: string;
  /** Source positions of the file's keys, for located diagnostics. */
  positions: IParsedYaml;
  /** Every `{{env.NAME}}` the check uses, scripts and the checks it `use`s included, sorted and without repeats. */
  environmentNames: readonly string[];
  /** `null` when the file has no schedule. */
  schedule: ILoadedSchedule | null;
  /**
   * One per `file.steps` entry, in order; a `use` step is replaced by the steps of the check it names, so this can
   * hold more steps than the file.
   */
  steps: ILoadedStep[];
}
