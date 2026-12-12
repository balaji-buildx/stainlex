import type { IMonitorEnvironmentConfig } from './i-monitor-environment-config.js';

/**
 * The environments file, `monitors/environments.yml` (F48, appendix A.5).
 */
export interface IMonitorEnvironmentsFile {
  /** The environments, by name. */
  environments: Record<string, IMonitorEnvironmentConfig>;
}
