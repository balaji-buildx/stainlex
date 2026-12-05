import type { ConflictClass } from '../enums/conflict-class.enum.js';
import type { ConflictMeasurementVerdict } from '../enums/conflict-measurement-verdict.enum.js';

/**
 * One row of the D15 table parity report v2 prints (task 643): a fixture and its conflicted-path
 * counts per class.
 */
export interface IConflictTableRow {
  /** The fixture matrix row's id. */
  fixtureId: string;
  /** Regenerations that conflicted, or `null` when the fixture was not regenerated. */
  conflictedRegenerations: number | null;
  /** Conflicted paths per class, or `null` when the fixture was not regenerated. */
  countsByClass: Record<ConflictClass, number> | null;
  /** All conflicted paths, or `null` when the fixture was not regenerated. */
  totalPaths: number | null;
  /** What the row allows the report to say. */
  verdict: ConflictMeasurementVerdict;
  /** Why, quotable. */
  note: string;
}
