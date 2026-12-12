/**
 * One named environment (F48, appendix A.5).
 */
export interface IMonitorEnvironmentConfig {
  /** Absent: the SDK-model environment of that name, else the spec's first server. */
  baseUrl?: string;
  /** Variables added to the checks in this environment. */
  variables?: Record<string, string>;
  /** Headers added to every request step of checks in this environment. */
  headers?: Record<string, string>;
}
