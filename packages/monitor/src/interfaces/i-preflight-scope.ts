import type { IMonitorApiModel } from './i-monitor-api-model.js';
import type { IMonitorEnvironmentsFile } from './i-monitor-environments-file.js';

/**
 * What the pre-flight of a check reads besides the check itself (F48, design §5 step 3); one per run.
 */
export interface IPreflightScope {
  /** The process environment core passes in, which `{{env.NAME}}` reads. */
  environment: Readonly<Record<string, string>>;
  /** The `--environment` to run in, or `null` for each check's own. */
  environmentName: string | null;
  /** `environments.yml`, or `null` when it is absent or invalid. */
  environmentsFile: IMonitorEnvironmentsFile | null;
  /** The SDK model and spec; `null` when no selected check needs them or they could not be loaded. */
  apiModel: IMonitorApiModel | null;
}
