import type { IGuessedPaginationScheme } from './i-guessed-pagination-scheme.js';

/**
 * The pagination schemes `init` proposes for a spec.
 */
export interface IPaginationGuess {
  /** The schemes, in the order their first method is met. */
  schemes: IGuessedPaginationScheme[];
  /**
   * The dotted paths of the `list` methods no matcher fits, in walk order; a top-level method is
   * just `list`. They get no scheme, and `init` raises nothing for them itself: the emitter writes
   * `paginated: true` on each, so F13's pass raises `Method/PaginatedWithoutMatchingScheme`.
   */
  unmatchedMethodPaths: string[];
}
