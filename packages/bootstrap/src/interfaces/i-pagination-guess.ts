import type { IGuessedPaginationScheme } from './i-guessed-pagination-scheme.js';

/**
 * The pagination schemes `init` proposes for a spec.
 */
export interface IPaginationGuess {
  /** The schemes, in the order their first method is met. */
  schemes: IGuessedPaginationScheme[];
  /**
   * The dotted paths of the `list` methods no matcher fits, in walk order. They get no scheme, and
   * `init` raises nothing for them itself.
   */
  unmatchedMethodPaths: string[];
}
