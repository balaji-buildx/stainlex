import type { JsonValue } from './i-json-value';

/**
 * One step of a scripted WebSocket exchange; a client session's steps are `send`, `receive`, `waitMs`,
 * `waitForReconnecting` and `close`, one key each.
 *
 * @remarks
 * Mirrors `IWebSocketStep` in `@stainlex/conformance` (see `i-json-value.ts`). The harness's loader
 * refuses `terminate` in a client session, so the driver never sees it.
 */
export interface IWebSocketStep {
  /** Sends this value as one JSON text message. */
  send?: JsonValue;
  /** Waits for this many more `message` events; a close ends the wait early. */
  receive?: number;
  /** Waits this many milliseconds. */
  waitMs?: number;
  /**
   * Waits until the connection announces a reconnect (a `reconnecting` item) not yet waited for; a
   * close ends the wait early, and a bounded wait that runs out is a fault.
   */
  waitForReconnecting?: true;
  /** Closes the connection with this code. */
  close?: number;
  /** Server only: destroys the socket with no close frame. */
  terminate?: true;
}
