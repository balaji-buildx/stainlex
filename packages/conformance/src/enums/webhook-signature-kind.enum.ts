/**
 * One `v1,<sig>` entry the driver writes into a signed webhook's `webhook-signature` header (F17
 * contract 4, MB-16, M2b task 66).
 */
export enum WebhookSignatureKind {
  /** Signed with the directive's `secret` over `<id>.<timestamp>.<payload>`. */
  valid = 'valid',
  /** Signed with the `secret` over the same content with a timestamp one second earlier than the header's. */
  stale = 'stale',
  /** Signed over the same content with a fixed key that is not the `secret`. */
  wrongKey = 'wrongKey',
}
