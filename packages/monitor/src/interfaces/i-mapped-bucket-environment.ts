import type { IMappedEnvironment } from './i-mapped-environment.js';
import type { IMonitorStepScriptsConfig } from './i-monitor-step-scripts-config.js';
import type { IRunscopeEnvironment } from './i-runscope-environment.js';

/**
 * One Runscope environment of an import, mapped once for the whole bucket (F48 task 961, mapping page sections 5 and
 * 6).
 *
 * @remarks
 * The scripts are kept apart because Runscope runs them at different times (raw 11 section 2): the initial script
 * once before the first step, the pre-request and post-response scripts around every request step.
 */
export interface IMappedBucketEnvironment {
  /** The environment as read, for its `id` and `parent_environment_id`. */
  source: IRunscopeEnvironment;
  /** Its `environments.yml` entry and the check settings it becomes. */
  mapped: IMappedEnvironment;
  /** Its initial `script`; `null` when it has none or it cannot run here. */
  initialScript: string | null;
  /** Its pre-request (`before`) and post-response (`after`) scripts; `null` when it has none or one cannot run here. */
  requestScripts: IMonitorStepScriptsConfig | null;
}
