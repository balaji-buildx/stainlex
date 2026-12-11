import type { MonitorNotificationStatus } from '../enums/monitor-notification-status.enum.js';

/**
 * What happened to the Slack message of one route in a run (F48, appendix C.2).
 */
export interface IMonitorNotificationResult {
  /** The webhook's `{{env.NAME}}` reference, never its URL. */
  webhook: string;
  /** What happened to the message. */
  status: MonitorNotificationStatus;
  /** Why it failed or was not sent, redacted; `null` when it was sent. */
  reason: string | null;
}
