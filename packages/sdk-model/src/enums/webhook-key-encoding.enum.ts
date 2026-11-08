/**
 * How a webhook signing key is encoded (F17), from `webhook_key_opt.encoding`. The values are the
 * config's spellings.
 */
export enum WebhookKeyEncoding {
  /** The key is base64, with an optional `whsec_` prefix; the default (S3, S6). */
  base64 = 'base64',
  /** The key's own bytes are used as they are. */
  utf8 = 'utf-8',
}
