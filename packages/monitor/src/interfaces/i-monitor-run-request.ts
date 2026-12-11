import type { IMonitorDaemonRequest } from './i-monitor-daemon-request.js';

/**
 * What `monitor run` asks the monitor to run once (F48, appendix D.2, amended by appendix 2 §K.3).
 *
 * @remarks
 * Every field of {@link IMonitorDaemonRequest}, plus the check selection; declared this way round so the two never
 * drift. No `startDirectory`: the one copy is `buildSource.startDirectory` (pre-flight C23).
 */
export interface IMonitorRunRequest extends IMonitorDaemonRequest {
  /** The checks named on the command line; empty for every check. */
  names: string[];
  /** Whether `--due` is on: only the checks whose schedule is due run (design §8.1). */
  isDueOnly: boolean;
}
