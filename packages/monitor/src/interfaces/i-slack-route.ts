import type { MonitorNotifyMode } from '../enums/monitor-notify-mode.enum.js';

/**
 * One webhook and the checks that post to it (F48, appendix 2 §J.5).
 */
export interface ISlackRoute {
  /** The `{{env.NAME}}` of the route's webhook, never the URL. */
  webhookReference: string;
  /** The checks routed to it, sorted by name. */
  checkNames: readonly string[];
  /** Each check's `notify`, parallel to `checkNames`. */
  notifyModes: readonly MonitorNotifyMode[];
}
