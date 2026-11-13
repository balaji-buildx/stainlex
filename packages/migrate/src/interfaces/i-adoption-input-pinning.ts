import type { IRungResult } from './i-rung-result.js';

/**
 * The input-pinning ladder's result (`adopt` step 1, precondition 3): every rung's trace line, and
 * whether the spec and config are pinned.
 */
export interface IAdoptionInputPinning {
  /** Rungs 1 to 5, in order, each with its outcome; the same repository and flags give the same trace. */
  rungs: readonly IRungResult[];
  /**
   * Whether rung 2 pinned the candidate, rung 3 passed and no rung failed. A `.stats.yml` with
   * no usable `configured_endpoints` leaves rung 3 unable to run, so it never pins. A date-paired or count-only
   * candidate is not pinned: it raises `Adoption/InputsUnpinned`, which only a reasoned
   * `diagnostics.ignored` entry can suppress, and suppressing it never sets this.
   */
  isPinned: boolean;
}
