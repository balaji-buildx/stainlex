/**
 * A call's webhook signing directive: the driver signs `payload` at run time and passes it, with the
 * signed headers, to a webhook-unwrap method as `body` and `headers`.
 *
 * @remarks
 * Mirrors `IWebhookSigning` in `@stainlex/conformance` (see `i-json-value.ts`). `signatures` holds the
 * text of the harness's `WebhookSignatureKind`, so the driver can fault on one it does not know.
 */
export interface IWebhookSigning {
  /**
   * The key: a `whsec_` key is stripped and base64-decoded, any other is used as its UTF-8 bytes. The
   * prefix-decides rule is UNCONFIRMED; a base64 key is written with its `whsec_` prefix.
   */
  secret: string;
  /** The raw body that is signed and passed as `body`. */
  payload: string;
  /** Seconds added to the driver's clock for `webhook-timestamp`. */
  timestampOffsetSeconds: number;
  /** One `v1,<sig>` entry per item: `valid`, `stale` or `wrongKey`. */
  signatures: string[];
  /** When set, one byte of the body is changed after signing. */
  alterBodyAfterSigning?: true;
  /** The header names left out of `headers`. */
  omitHeaders?: string[];
}
