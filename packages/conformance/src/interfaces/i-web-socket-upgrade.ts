import type { IncomingMessage } from 'node:http';
import type { Duplex } from 'node:stream';

/**
 * One `upgrade` event of the scripted server's HTTP server, as `node:http` hands it over (unconfirmed
 * name).
 */
export interface IWebSocketUpgrade {
  /** The `GET` with `Upgrade: websocket`. */
  request: IncomingMessage;
  /** The connection's socket, no longer read by the HTTP server. */
  socket: Duplex;
  /** The first bytes after the request head, which the WebSocket server must replay. */
  head: Buffer;
}
