import type { ParityCheckKind } from '../enums/parity-check-kind.enum.js';

/**
 * One difference a parity check found between a baseline SDK and a new one.
 */
export interface IParityDifference {
  /** The check that found it. */
  check: ParityCheckKind;
  /** What differs: a test, a surface symbol's path, or a recorded request. */
  subject: string;
  /** One sentence saying how it differs, ending without a full stop. */
  detail: string;
}
