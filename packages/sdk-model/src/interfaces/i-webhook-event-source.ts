/**
 * One event of a webhook-unwrap method, before its body is resolved (F17): what it is called and
 * which `webhooks` entry it comes from.
 */
export interface IWebhookEventSource {
  /** Its `event_types` key, or, when `event_types` is empty, its `webhooks` entry name. */
  eventName: string;
  /** The `webhooks` entry whose operations it comes from. */
  webhookName: string;
}
