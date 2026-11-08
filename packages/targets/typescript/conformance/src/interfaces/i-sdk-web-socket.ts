import type { JsonValue } from './i-json-value';

/**
 * One item of a WebSocket connection's async iteration, as far as the driver reads it: the runtime's
 * `WebSocketStreamMessage` (task 76). Unconfirmed name.
 */
export interface ISdkWebSocketMessage {
  /** `message`, `error`, `reconnecting`, `reconnected` or `close`. */
  type: string;
  /** The server event of a `message` item. */
  message?: JsonValue;
  /** The close code of a `close` item. */
  code?: number;
}

/**
 * The close options of `WebSocketConnection.close`. Unconfirmed name.
 */
export interface ISdkWebSocketCloseOptions {
  /** The close code. */
  code: number;
  /** The close reason. */
  reason: string;
}

/**
 * The reconnect options a `reconnect: continue` session passes: a handler that returns nothing, which
 * the runtime reads as reconnecting with the same query and headers. Unconfirmed name.
 */
export interface ISdkReconnectOptions {
  /** Called before each reconnect attempt. */
  onReconnecting(): undefined;
}

/**
 * The options a WebSocket class is built with: the mapped request options, `reconnect` replaced by its
 * handler. Unconfirmed name.
 */
export type SdkWebSocketOptions = Readonly<Record<string, JsonValue | ISdkReconnectOptions>>;

/**
 * A generated `<Resource>WS` connection, as far as the driver uses it. Unconfirmed name.
 */
export interface ISdkWebSocketConnection {
  /** Sends one client event, queued while the socket is not open. */
  send(event: JsonValue): void;
  /** Closes the connection, which never reconnects after it. */
  close(options: ISdkWebSocketCloseOptions): void;
  /** Reads the connection's items in order. */
  [Symbol.asyncIterator](): AsyncIterator<ISdkWebSocketMessage>;
}

/**
 * A generated `<Resource>WS` class: `new <Resource>WS(client, options)`. Unconfirmed name.
 */
export type SdkWebSocketClass = new (
  client: object,
  options: SdkWebSocketOptions,
) => ISdkWebSocketConnection;
