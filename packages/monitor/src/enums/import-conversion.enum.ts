/**
 * How faithfully one Runscope item converted (F48, mapping page "Conversion" column; appendix F.1 step 2).
 */
export enum ImportConversion {
  /** Converts with no change in behaviour. A syntactic rewrite counts (design decision U-5). */
  exact = 'exact',
  /** Converts, and the report names what differs. */
  withChanges = 'withChanges',
  /** Not converted and not written; the report says what to do by hand. */
  manual = 'manual',
}
