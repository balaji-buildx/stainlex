import type { IParityCheckRequest } from '../interfaces/i-parity-check-request.js';
import type { IParityDifference } from '../interfaces/i-parity-difference.js';

/**
 * Runs output parity checks 1–3 on a baseline SDK against a new one (output parity §3–§5, M7 design
 * §3.4), for `adopt`'s internal drift class: an internal path is accepted only when they find no
 * difference.
 *
 * @remarks
 * A port so drift classification (task 621) does not wait for the parity runner (task 631), which
 * implements it. Its own readers, compile check and wire recorder stay behind it.
 */
export interface IParityCheck {
  /**
   * Compares two trees of one target.
   *
   * @param request - the target and the two SDK directories.
   * @returns every difference found, in a stable order; empty when all three checks pass.
   */
  check(request: IParityCheckRequest): Promise<readonly IParityDifference[]>;
}
