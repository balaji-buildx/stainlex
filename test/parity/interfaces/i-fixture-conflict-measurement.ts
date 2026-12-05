import type { ConflictClass } from '../enums/conflict-class.enum.js';
import type { ConflictMeasurementVerdict } from '../enums/conflict-measurement-verdict.enum.js';
import type { IClassifiedConflictPath } from './i-classified-conflict-path.js';

/**
 * One fixture's row of the D15 measurement (task 643): how many regenerations conflicted and in
 * which classes of file.
 */
export interface IFixtureConflictMeasurement {
  /** The fixture matrix row's id. */
  fixtureId: string;
  /** How many regenerations ran. */
  regenerations: number;
  /** The regenerations that opened a conflict review, by number. */
  conflictedRegenerations: number[];
  /** Every conflicted path, in regeneration then path order. */
  conflictedPaths: IClassifiedConflictPath[];
  /** Conflicted paths per class; the counts add up to `conflictedPaths.length`. */
  countsByClass: Record<ConflictClass, number>;
  /** What the conflicts allow the measurement to say. */
  verdict: ConflictMeasurementVerdict;
  /** Why the verdict is what it is, in words the report can quote. */
  note: string;
}
