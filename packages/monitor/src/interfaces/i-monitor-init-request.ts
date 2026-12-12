import type { MonitorRunnerTarget } from '../enums/monitor-runner-target.enum.js';

/**
 * What `monitor init --target` asks for (F48, appendix D.2, appendix §G; M16 design §7).
 */
export interface IMonitorInitRequest {
  /**
   * The target to write the deploy files for: a CI system or a serverless runner. Named `ci` since M13, where it was
   * a CI provider; `--ci` stays an alias of `--target`.
   */
  ci: MonitorRunnerTarget;
  /** The directory of the check files (`--dir`), whose `{{env.NAME}}` uses become the deploy files' secret names. */
  checkDirectory: string;
  /** `--output`: the workflow file for a CI target, the directory the files go under for a serverless one; or `null` for the default paths. */
  outputPath: string | null;
}
