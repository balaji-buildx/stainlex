import type { Milestone } from '../enums/milestone.enum.js';
import type { IAdaptationTarget } from './i-adaptation-target.js';

/**
 * A named workaround applied to copies of the spec and config before the build, until the milestone
 * whose feature makes it unnecessary (parity gate plan §4).
 */
export interface ISpecAdaptation {
  /** Its name, a camelCase verb phrase that says what it changes. */
  name: string;
  /** The milestone that removes it. It is applied while the current milestone is earlier. */
  removedAt: Milestone;
  /** The feature whose landing removes it, for example `F6`. */
  removedBy: string;
  /**
   * Applies it.
   *
   * @param target - the copies to change in place.
   * @returns one line per node it changed, for the run's log.
   */
  apply(target: IAdaptationTarget): string[];
}
