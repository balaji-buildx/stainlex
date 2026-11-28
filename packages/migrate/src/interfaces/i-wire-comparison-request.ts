import type { IRecordedRequest } from './i-recorded-request.js';

/**
 * Two wire recordings of one baseline's tests to compare (output parity §5).
 */
export interface IWireComparisonRequest {
  /** What the baseline SDK sent, in arrival order. */
  readonly baseline: readonly IRecordedRequest[];
  /** What the new SDK sent running the same tests, in arrival order. */
  readonly head: readonly IRecordedRequest[];
  /**
   * The header carrying a generated idempotency key, lower case, as
   * `client_settings.idempotency.header` names it; `null` when the config names none, as for every
   * pinned baseline (`_idempotency_header = None`).
   */
  readonly idempotencyHeader: string | null;
}
