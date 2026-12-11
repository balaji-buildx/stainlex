/**
 * What one POST to a Slack webhook came to (F48, appendix D.1, amended by appendix 2 §K.2).
 *
 * @remarks
 * No `attempts`: the adapter makes one POST per call (pre-flight C23).
 */
export interface ISlackDeliveryOutcome {
  /** Whether the webhook accepted the message. */
  isDelivered: boolean;
  /** The HTTP status code; `null` when no response arrived. */
  status: number | null;
  /** A 429's `Retry-After`, in milliseconds; `null` when there was none. */
  retryAfterMs: number | null;
  /** Why it was not delivered, redacted; `null` when it was. */
  reason: string | null;
}
