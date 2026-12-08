import type { AdoptionRungOutcome } from '../enums/adoption-rung-outcome.enum.js';

/**
 * One line of the input-pinning ladder's trace: a rung, what it found and why.
 */
export interface IRungResult {
  /** The rung's number, 1 to 5 (M7 design §3.3 step 2). */
  rung: number;
  /** What it found. */
  outcome: AdoptionRungOutcome;
  /** The evidence or the reason it did not apply, as one sentence for the report. */
  detail: string;
}
