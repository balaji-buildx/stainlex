/**
 * What the SDK does with an event a `streaming.on_event` handler matches (F14 contract 3): its
 * `handle`.
 *
 * @remarks
 * `StreamingAction` is an unconfirmed name (M2b task 71). The runtime vocabulary each action renders
 * as is task 72's (`core/streaming.ts` in the TypeScript runtime).
 */
export enum StreamingAction {
  /** Parses the data as JSON into the event type and yields it; a truthy `error_property` raises. */
  yield = 'yield',
  /** Ends iteration, reading the connection to its end. */
  done = 'done',
  /** Raises an API error carrying the data, or its `error_property`. */
  error = 'error',
  /** Ends iteration and closes the connection without reading the rest. */
  break = 'break',
  /** Skips the event. */
  continue = 'continue',
}
