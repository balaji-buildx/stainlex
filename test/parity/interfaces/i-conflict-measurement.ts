import type { ConflictClass } from '../enums/conflict-class.enum.js';
import type { IConflictTableRow } from './i-conflict-table-row.js';
import type { IFixtureConflictMeasurement } from './i-fixture-conflict-measurement.js';

/**
 * The D15 conflict measurement (task 643), as `test/parity/results/d15-conflicts.json` holds it and
 * parity report v2 reads it. Observational (ON-13 item 8): it gates nothing and has no timestamp.
 */
export interface IConflictMeasurement {
  /** The decision measured. */
  decision: 'D15';
  /** The classes, in table column order. */
  classes: ConflictClass[];
  /** The measured fixtures, by id. */
  fixtures: IFixtureConflictMeasurement[];
  /** The table for parity report v2: every adoption fixture, measured or not, by id. */
  table: IConflictTableRow[];
  /** What the whole measurement can and cannot say. */
  conclusion: string;
}
