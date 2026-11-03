/**
 * How often an atom of a regular expression repeats.
 */
export interface IPatternQuantifier {
  /** The fewest repetitions. */
  min: number;
  /** The most repetitions, or `null` when unbounded. */
  max: number | null;
}
