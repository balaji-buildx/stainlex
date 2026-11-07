import type { WebSocketLike, WebSocketMessageData, WebSocketSocketListeners } from './socket';

/**
 * A frame's payload as the `ws` package delivers it: a `Buffer` (a `Uint8Array`) by default, an
 * `ArrayBuffer` or an array of fragments under other `binaryType` settings.
 */
export type NodeWebSocketData = Uint8Array | ArrayBuffer | Uint8Array[];

/** The options this SDK gives the `ws` package's `WebSocket`: the handshake headers. */
export type NodeWebSocketOptions = { headers?: Record<string, string> };

/**
 * The part of the `ws` package's `WebSocket` this SDK uses. It is declared here rather than imported
 * so that only the file that opens a Node socket depends on `ws`, an optional peer dependency.
 */
export type NodeWebSocket = WebSocketLike & {
  on(event: 'open', listener: () => void): unknown;
  on(event: 'message', listener: (data: NodeWebSocketData, isBinary: boolean) => void): unknown;
  on(event: 'error', listener: (error: Error) => void): unknown;
  /** The reason is a `Buffer` from the `ws` package, and a string from Bun's built-in `ws`. */
  on(event: 'close', listener: (code: number, reason: Uint8Array | string) => void): unknown;
};

/** The `ws` package's `WebSocket` class, as this SDK constructs it. */
export type NodeWebSocketConstructor = new (url: URL, options?: NodeWebSocketOptions) => NodeWebSocket;

const decoder = new TextDecoder();

/** Joins a frame's payload into one run of bytes. */
const joinBytes = (data: NodeWebSocketData): Uint8Array => {
  if (data instanceof ArrayBuffer) {
    return new Uint8Array(data);
  }
  if (!Array.isArray(data)) {
    return data;
  }
  const joined = new Uint8Array(data.reduce((total, part) => total + part.byteLength, 0));
  data.reduce((offset, part) => {
    joined.set(part, offset);
    return offset + part.byteLength;
  }, 0);
  return joined;
};

/**
 * Turns a frame into what the connection reads: a text frame as a string, a binary frame as plain
 * bytes (a copy, not the `Buffer` that `ws` may reuse).
 */
const readNodeMessage = (data: NodeWebSocketData, isBinary: boolean): WebSocketMessageData => {
  const bytes = joinBytes(data);
  return isBinary ? Uint8Array.from(bytes) : decoder.decode(bytes);
};

/**
 * Opens a socket with the `ws` package and reports its events to `listeners`.
 *
 * @param WebSocketClass - the `ws` package's `WebSocket`, passed in by the file that imports `ws`.
 * @param url - the `ws:` or `wss:` URL to open.
 * @param headers - the handshake headers: the client's request headers (its credentials and `Accept`).
 * @param listeners - what to call on open, message, error and close.
 * @returns the socket, which the connection sends on and closes.
 */
export const openNodeSocket = (
  WebSocketClass: NodeWebSocketConstructor,
  url: URL,
  headers: Record<string, string>,
  listeners: WebSocketSocketListeners,
): WebSocketLike => {
  const socket = new WebSocketClass(url, { headers });
  socket.on('open', () => listeners.onOpen());
  socket.on('message', (data, isBinary) => listeners.onMessage(readNodeMessage(data, isBinary)));
  socket.on('error', (error) => listeners.onError(error));
  socket.on('close', (code, reason) =>
    listeners.onClose(code, typeof reason === 'string' ? reason : decoder.decode(reason)),
  );
  return socket;
};
