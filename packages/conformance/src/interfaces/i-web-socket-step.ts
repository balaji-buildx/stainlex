import type { JsonValue } from '@stainlex/config';

/**
 * One step of a scripted WebSocket exchange (M2b task 65, MB-9). A step has exactly one key.
 *
 * @remarks
 * - On the server (`IScriptedResponse.webSocket`), the steps are `send`, `receive`, `close` and
 *   `terminate`, run in order on the accepted connection.
 * - On the client (`IScenarioCall.session`), the steps are `send`, `receive`, `waitMs` and `close`, run
 *   in order by the driver's `webSocketSession` mode.
 * - The loader refuses a step with two keys, and a key the side does not run.
 */
export interface IWebSocketStep {
  /** Sends this value as one JSON text message. */
  send?: JsonValue;
  /**
   * Waits for this many more messages from the other side: client messages on the server, `message`
   * events on the client. A close ends the wait early.
   */
  receive?: number;
  /** Client only: waits this many milliseconds. */
  waitMs?: number;
  /** Sends a close frame with this code. */
  close?: number;
  /** Server only: destroys the TCP socket with no close frame, so the client sees 1006. */
  terminate?: true;
}
