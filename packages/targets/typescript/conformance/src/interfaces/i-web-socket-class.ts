/**
 * An instance of `ws`'s `WebSocket`, as far as the guard relies on it. Unconfirmed name.
 */
export interface IWebSocketInstance {
  /** The connection state. */
  readonly readyState: number;
}

/**
 * `ws`'s `WebSocket` class, as the guard subclasses it: the address first, the protocols and options
 * passed through unread. `ws` is typed here, never imported, so the driver compiles beside an SDK with
 * no `ws` or `@types/ws`. Unconfirmed name.
 */
export type WebSocketClass = new (
  address: string | URL | null,
  ...settings: unknown[]
) => IWebSocketInstance;
