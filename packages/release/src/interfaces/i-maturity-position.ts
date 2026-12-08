import type { MaturityRung } from '../enums/maturity-rung.enum.js';

/** An SDK's position on the maturity ladder, with the diagnostics that put it there (F38). */
export interface IMaturityPosition {
  /** The rung the SDK stands on. */
  readonly rung: MaturityRung;
  /** How many Errors and Fatals remain. */
  readonly errorCount: number;
  /** How many Warnings remain. */
  readonly warningCount: number;
  /** How many Notes remain. */
  readonly noteCount: number;
}
