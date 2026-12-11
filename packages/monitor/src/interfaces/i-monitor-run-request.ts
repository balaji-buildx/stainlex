import type { IMonitorDaemonRequest } from './i-monitor-daemon-request.js';

/**
 * What `monitor run` asks the monitor to run once (F48, appendix D.2, amended by appendix 2 §K.3 and §K.9).
 *
 * @remarks
 * Every field of {@link IMonitorDaemonRequest}, plus the check selection and the report file; declared this way
 * round so the two never drift. No `startDirectory`: the one copy is `buildSource.startDirectory` (pre-flight C23).
 */
export interface IMonitorRunRequest extends IMonitorDaemonRequest {
  /** The checks named on the command line; empty for every check. */
  names: string[];
  /** Whether `--due` is on: only the checks whose schedule is due run (design §8.1). */
  isDueOnly: boolean;
  /**
   * Where the self-contained HTML run report is written (`--report-file`, default `.stainlex/monitor-report.html`);
   * `null` under `--no-report-file`. The daemon writes its own reports (task 944), so this field is the run's only.
   */
  reportPath: string | null;
  /**
   * Each check's scheduled fires the daemon skipped because the check's previous run was still going (design §8.3),
   * by check name; a check absent here skipped none. Set on the check's result as `overlapSkipped`, and not counted
   * again as missed runs. Empty under `monitor run`.
   */
  overlapSkippedByName: ReadonlyMap<string, number>;
}
