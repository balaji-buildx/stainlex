import type { ICustomCodeDiff } from './i-custom-code-diff.js';

/**
 * How a human resolved one conflict review in task 641's adoption repository.
 */
export interface IReviewResolution {
  /** The paths both sides of the review changed, which the human resolved. */
  resolvedPaths: string[];
  /**
   * The custom code the human kept in those paths: the resolution's diff from the review's generated
   * side, as `generated..next` must show it for those paths once the review lands.
   */
  keptCustomCode: ICustomCodeDiff[];
}
