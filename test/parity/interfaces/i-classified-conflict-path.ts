import type { ConflictClass } from '../enums/conflict-class.enum.js';

/**
 * One path a regeneration's conflict review made a human resolve, with its class (task 643).
 */
export interface IClassifiedConflictPath {
  /** The regeneration that conflicted, 1 to 10. */
  regeneration: number;
  /** The path, relative to the repository's root. */
  path: string;
  /** The one class the path falls into. */
  conflictClass: ConflictClass;
}
