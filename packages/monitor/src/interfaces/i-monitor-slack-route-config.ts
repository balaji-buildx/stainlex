/**
 * Where a check posts its Slack message (F48, appendix A.1).
 */
export interface IMonitorSlackRouteConfig {
  /** The webhook, written as exactly `{{env.NAME}}` so no secret sits in the file. */
  webhook: string;
}
