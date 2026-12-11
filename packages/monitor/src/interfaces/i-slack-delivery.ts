/**
 * One message to post to one Slack incoming webhook (F48, appendix D.1).
 */
export interface ISlackDelivery {
  /** The webhook URL, resolved from the route's `{{env.NAME}}`; never logged or reported. */
  webhookUrl: string;
  /** The message, rendered and redacted (appendix §B). */
  text: string;
}
