import type { WebhookSignatureKind } from '../enums/webhook-signature-kind.enum.js';

/**
 * A call's webhook signing directive (MB-16, M2b task 66): the driver signs `payload` at run time and
 * passes it to a webhook-unwrap method as `args.body`, with the signed headers as `args.headers`.
 *
 * @remarks
 * The signature is computed at run time, because a Standard Webhooks timestamp more than 300 s from
 * the verifier's clock is refused and the SDK has no clock hook (F17 contract 5).
 */
export interface IWebhookSigning {
  /**
   * The key the signatures are made with. A `whsec_` key is stripped of the prefix and base64-decoded;
   * any other key is used as its UTF-8 bytes (F17 contract 3). The directive carries no encoding, so
   * the prefix decides: that rule is the harness's own and UNCONFIRMED, so write a base64 key with its
   * `whsec_` prefix.
   */
  secret: string;
  /** The raw body that is signed and passed as `args.body`. */
  payload: string;
  /** Seconds added to the driver's clock for `webhook-timestamp`; negative for a past timestamp. */
  timestampOffsetSeconds: number;
  /** One `v1,<sig>` entry per item, in order, joined by spaces into `webhook-signature`. */
  signatures: WebhookSignatureKind[];
  /** When set, one byte of the body is changed after signing, so no signature matches. */
  alterBodyAfterSigning?: true;
  /** The header names left out of `args.headers`, for example `webhook-id`. */
  omitHeaders?: string[];
}
