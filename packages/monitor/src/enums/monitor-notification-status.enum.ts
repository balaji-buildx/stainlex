/**
 * What happened to one Slack message of a run (F48, appendix C.2).
 */
export enum MonitorNotificationStatus {
  /** The webhook accepted it. */
  sent = 'sent',
  /** It was attempted and not accepted. */
  failed = 'failed',
  /** It was not attempted, such as under `--no-notify` or with nothing to report. */
  notSent = 'notSent',
}
