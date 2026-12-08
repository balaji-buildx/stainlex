/**
 * Why `PatternValueService.generate` gave no value for a pattern (F35): the three causes a finding
 * names, in stainlex's own words.
 */
export enum PatternFailure {
  /**
   * The walk at no raise writes anything: the pattern holds a lookaround, a back-reference to no group,
   * an unknown Unicode property or a class the generator writes no value for.
   */
  unwritableConstruct = 'unwritableConstruct',
  /** No raise reaches the minimum length, or the shortest value written passes the maximum. */
  unreachedLength = 'unreachedLength',
  /** A value of an allowed length is written, but the pattern refuses it, as `^a\b$` does `a`. */
  valueRejected = 'valueRejected',
}
