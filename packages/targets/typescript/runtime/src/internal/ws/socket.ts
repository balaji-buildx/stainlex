/**
 * A message as a socket adapter hands it on: a text frame as a string, a binary frame as its bytes.
 */
export type WebSocketMessageData = string | Uint8Array;

/**
 * What a socket adapter reports about one socket. The connection gives each socket its own set, so a
 * late event from a socket it has already replaced can be told apart and ignored.
 */
export type WebSocketSocketListeners = {
  /** The handshake finished; sends now go out at once. */
  onOpen: () => void;
  /** A frame arrived. */
  onMessage: (data: WebSocketMessageData) => void;
  /** The socket reported an error. A close normally follows. */
  onError: (error: Error) => void;
  /** The socket closed, with the close code and reason it closed with. */
  onClose: (code: number, reason: string) => void;
};

/**
 * One socket as the connection uses it, the same for the `ws` package and a browser's `WebSocket`.
 */
export type WebSocketLike = {
  /** One of the four `WebSocketReadyState` values. */
  readonly readyState: number;
  /** Writes one text frame. */
  send(data: string): void;
  /** Starts the closing handshake. */
  close(code?: number, reason?: string): void;
};

/** The four socket states of RFC 6455, numbered as every WebSocket implementation numbers them. */
export const WebSocketReadyState = {
  CONNECTING: 0,
  OPEN: 1,
  CLOSING: 2,
  CLOSED: 3,
} as const;
