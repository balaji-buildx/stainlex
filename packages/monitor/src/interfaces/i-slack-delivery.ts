import type { ISlackWebhookBody } from './i-slack-webhook-body.js';

/**
 * One message to post to one Slack incoming webhook (F48, appendix D.1, amended by the 2026-12-11 card layout).
 */
export interface ISlackDelivery {
  /** The webhook URL, resolved from the route's `{{env.NAME}}`; never logged or reported. */
  webhookUrl: string;
  /** The body to POST as JSON, rendered and redacted (appendix §B). */
  body: ISlackWebhookBody;
}
