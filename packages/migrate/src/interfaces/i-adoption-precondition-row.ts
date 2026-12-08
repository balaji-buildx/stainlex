import type { AdoptionCheckOutcome } from '../enums/adoption-check-outcome.enum.js';

/**
 * One of the four preconditions of repo adoption §2, with what the run found.
 */
export interface IAdoptionPreconditionRow {
  /** The precondition's number, 1 to 4. */
  number: number;
  /** What it requires, in the words of repo adoption §2. */
  name: string;
  /** Whether it held. */
  outcome: AdoptionCheckOutcome;
  /** Why it did not hold, or `null` when it held or did not run. */
  detail: string | null;
}
