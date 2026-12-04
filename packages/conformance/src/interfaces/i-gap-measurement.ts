/**
 * One expected gap as measured on a run, with its exact D68 band (unconfirmed name).
 */
export interface IGapMeasurement {
  /** From the server's answer to the earlier request to the later request's arrival stamp. */
  measuredMs: number;
  /**
   * How early the later request's head may have arrived before its stamp: the width of
   * `[earliestReceivedAtMs, receivedAtMs]`, set by the server's event-loop turns. A detector only,
   * never subtracted from the gap.
   */
  stampLatenessMs: number;
  /** The band's inclusive lower edge. */
  lowerMs: number;
  /** The band's inclusive upper edge. */
  upperMs: number;
}
