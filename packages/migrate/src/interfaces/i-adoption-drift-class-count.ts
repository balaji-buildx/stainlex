import type { DriftClass } from '../enums/drift-class.enum.js';

/**
 * How many files and hunks of the generator drift fall into one class.
 */
export interface IAdoptionDriftClassCount {
  /** The class. */
  driftClass: DriftClass;
  /** The changed files in it. */
  fileCount: number;
  /** Their hunks, each hunk counted in its file's class (coordinator ruling, task 621). */
  hunkCount: number;
}
