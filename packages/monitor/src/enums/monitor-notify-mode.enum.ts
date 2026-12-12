/**
 * When a monitor run posts to Slack (F48, appendix A.1).
 */
export enum MonitorNotifyMode {
  /** Post after every run, passed or failed. */
  everyRun = 'every-run',
  /** Post only when a run failed. This is the default. */
  failures = 'failures',
}
