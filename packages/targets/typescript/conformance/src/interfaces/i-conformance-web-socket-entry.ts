/**
 * Where an SDK's WebSocket class for one name-map entry lives.
 *
 * @remarks
 * Mirrors `IConformanceWebSocketEntry` in `@stainlex/writer-kit` (see `i-json-value.ts`).
 */
export interface IConformanceWebSocketEntry {
  /** The module's path below `build/sdk/src`, without extension, for example `resources/realtime/ws`. */
  modulePath: string;
  /** The class the module exports, for example `RealtimeWS`. */
  className: string;
}
