/**
 * The names the TypeScript SDK gives one resource's WebSocket classes and the types they use (F14,
 * MB-8), all from the resource's class name.
 */
export interface IWebSocketNames {
  /** The Node class in `ws.ts`, `<Resource>WS`, for example `RealtimeWS` (MB-8). */
  nodeClassName: string;
  /** The browser class in `websocket.ts`, `<Resource>WebSocket`, for example `RealtimeWebSocket` (MB-8). */
  browserClassName: string;
  /** The union of the events the client sends, `<Resource>ClientEvent` (UNCONFIRMED, D38). */
  clientEventTypeName: string;
  /** The union of the events the server sends, `<Resource>ServerEvent` (UNCONFIRMED, D38). */
  serverEventTypeName: string;
  /**
   * The handshake query's type, `<Resource><Method>Params` (UNCONFIRMED, D38), or `null` when the
   * method has no `query_params_schema_uri`.
   */
  queryTypeName: string | null;
}
