/**
 * How a raw TCP client saw its connection to the scripted server end (unconfirmed name).
 */
export interface IRawConnectionOutcome {
  /** Every byte the server sent before the connection closed. */
  received: string;
  /** Whether the server ended the connection with a FIN, rather than resetting it. */
  endedCleanly: boolean;
}
