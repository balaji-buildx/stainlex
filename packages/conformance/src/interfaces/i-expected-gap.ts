import type { GapKind } from '../enums/gap-kind.enum.js';

/**
 * A measured gap between two recorded requests: from the server's answer to `from`
 * (`respondedAtMs[from]`) to the arrival of `to`, which lies in `[earliestReceivedAtMs[to],
 * receivedAtMs[to]]`.
 */
export interface IExpectedGap {
  /** The earlier request's index, 0-based in arrival order. */
  from: number;
  /** The later request's index, 0-based in arrival order. */
  to: number;
  /** Which band the gap must fall in. */
  kind: GapKind;
  /** The band's base, in milliseconds. */
  baseMs: number;
}
