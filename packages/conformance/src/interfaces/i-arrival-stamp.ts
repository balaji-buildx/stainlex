/**
 * When a request head reached the scripted server, as far as its event loop can tell (unconfirmed
 * name).
 */
export interface IArrivalStamp {
  /** The monotonic reading when Node delivered the head: the latest it can have arrived. */
  receivedAtMs: number;
  /** The reading at the loop turn before the one that delivered it: the earliest it can have arrived. */
  earliestReceivedAtMs: number;
}
