/**
 * A webhook the driver signed from a call's directive: what it passes to a webhook-unwrap method as
 * `body` and `headers`. Unconfirmed name.
 */
export interface ISignedWebhook {
  /** The raw body: the payload, with one byte changed when the directive alters it after signing. */
  body: string;
  /** The Standard Webhooks headers by lower-case name, without those the directive omits. */
  headers: Record<string, string>;
}
