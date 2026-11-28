import type { ParityCheckKind } from '../enums/parity-check-kind.enum.js';
import type { ParityCheckStatus } from '../enums/parity-check-status.enum.js';

/**
 * How one of the three parity checks ended.
 */
export interface IParityCheckOutcome {
  /** The check. */
  check: ParityCheckKind;
  /** Whether it passed, failed or did not run. */
  status: ParityCheckStatus;
  /** Why it did not run, ending without a full stop; `null` when it ran. */
  reason: string | null;
}
