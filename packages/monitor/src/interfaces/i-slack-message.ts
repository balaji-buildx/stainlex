import type { ISlackWebhookBody } from './i-slack-webhook-body.js';

/**
 * One message of a run: the body for one Slack webhook (F48, appendix 2 §J.5, amended by the 2026-12-11 card layout).
 */
export interface ISlackMessage {
  /** The route's `{{env.NAME}}`; the notifier resolves the URL, which is never in the body. */
  webhookReference: string;
  /** The body to POST, redacted. */
  body: ISlackWebhookBody;
}
