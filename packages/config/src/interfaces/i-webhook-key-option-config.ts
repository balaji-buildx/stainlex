/**
 * The object form of a webhook-unwrap method's `webhook_key_opt` (F17): the client option that holds
 * the signing key, and how the key is encoded.
 */
export interface IWebhookKeyOptionConfig {
  /** The name of the client option, a `client_settings.opts` entry; the schema does not require it. */
  readonly name?: string;
  /** `base64` (the default) or `utf-8`. */
  readonly encoding?: string;
}
