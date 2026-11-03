/**
 * Where `PatternValueService` is in a regular expression, and what the walk has found so far.
 */
export interface IPatternCursor {
  /** The pattern being walked, as the spec writes it. */
  readonly source: string;
  /** The index of the next character to read. */
  index: number;
  /**
   * How many extra repetitions the first unbounded quantifier still takes to reach the minimum
   * length; `0` once it has been spent.
   */
  extraRepetitions: number;
  /**
   * How many extra repetitions the bounded quantifiers still take, in order, each up to its
   * maximum, once no unbounded quantifier can reach the minimum length.
   */
  extraBoundedRepetitions: number;
  /** `false` once the walk meets a construct it cannot write a value for. */
  isSupported: boolean;
}
