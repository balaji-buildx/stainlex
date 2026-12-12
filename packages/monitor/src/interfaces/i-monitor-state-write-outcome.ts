/**
 * What writing the state gave (F48, M16 appendix §A.1): written, refused as a conflict, or failed.
 *
 * @remarks
 * `MonitorRunService` turns `isConflict` into `Monitor/StateConflict` (Warning) and any other problem into
 * `Monitor/StateUnwritable` (Error); either way the run's report and Slack stand.
 */
export interface IMonitorStateWriteOutcome {
  /** Whether the state is now the one given. */
  isWritten: boolean;
  /** Why it was not written, naming the cause and never the content; `null` once written. */
  problem: string | null;
  /** Whether the stored state changed since the run read it, so this run's state was not written over it. */
  isConflict: boolean;
}
