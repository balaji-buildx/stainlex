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

  /**
   * Called when a pass of the daemon failed, such as a state file that could not be written; the daemon goes on at
   * the next fire.
   *
   * @param message - what failed, with the time from `IClock`, every secret the checks use redacted.
   */
  onPassFailed(message: string): void;
}
