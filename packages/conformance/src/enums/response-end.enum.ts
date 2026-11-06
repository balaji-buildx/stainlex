/**
 * How the scripted server's response to a `chunks` request ended (unconfirmed name).
 *
 * @remarks
 * Read from the server side, so a scenario can tell a client that read to the end of a stream from one
 * that left it early (F14 contract 8: leaving a `for await` loop aborts the request).
 */
export enum ResponseEnd {
  /** Every chunk and the end of the body were written before the socket closed. */
  finished = 'finished',
  /** The socket closed before the response had been fully written. */
  closedByClient = 'closedByClient',
}
