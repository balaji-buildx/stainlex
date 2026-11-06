/**
 * A check on one header or query parameter. Exactly one key is set.
 */
export interface IValueMatcher {
  /** Equal to this text. */
  equals?: string;
  /** Present. */
  present?: true;
  /** Absent. */
  absent?: true;
  /** Equal to the same header or query parameter of recorded request `sameAs` (0-based, arrival order). */
  sameAs?: number;
  /** Matches this ECMAScript regular expression, anchored by the author. */
  pattern?: string;
}
