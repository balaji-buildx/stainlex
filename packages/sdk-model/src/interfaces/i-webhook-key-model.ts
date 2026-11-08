import type { WebhookKeyEncoding } from '../enums/webhook-key-encoding.enum.js';

/**
 * The signing key a verified webhook-unwrap method checks a webhook with (F17), from
 * `webhook_key_opt`.
 */
export interface IWebhookKeyModel {
  /** The snake_case name of the client option that holds the key, for example `webhook_secret`. */
  optionName: string;
  /** How the key is encoded: `base64` unless the object form says `utf-8`. */
  encoding: WebhookKeyEncoding;
}
