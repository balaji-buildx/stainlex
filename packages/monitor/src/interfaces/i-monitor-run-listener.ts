import type { IMonitorRunReport } from './i-monitor-run-report.js';

/**
 * Receives each run of `monitor daemon` (F48, appendix D.2).
 */
export interface IMonitorRunListener {
  /**
   * Called once per run, after its state is written.
   *
   * @param report - the run's report.
   */
  onRun(report: IMonitorRunReport): void;
}
