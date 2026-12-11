import type { MonitorCiProvider } from '../enums/monitor-ci-provider.enum.js';

/**
 * What `monitor init --ci` asks for (F48, appendix D.2, appendix §G).
 */
export interface IMonitorInitRequest {
  /** The CI system to write the scheduled workflow for. */
  ci: MonitorCiProvider;
  /** The directory of the check files (`--dir`), whose `{{env.NAME}}` uses become the workflow's secrets. */
  checkDirectory: string;
  /** The `--output` file, or `null` for the provider's default path. */
  outputPath: string | null;
}
