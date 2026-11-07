/**
 * Where an SDK's WebSocket class for one name-map entry lives, so a conformance driver can import it
 * by path (F14, M2b task 66).
 */
export interface IConformanceWebSocketEntry {
  /** The module's path below the SDK's `src/`, without extension, for example `resources/realtime/ws`. */
  modulePath: string;
  /** The class the module exports, for example `RealtimeWS`. */
  className: string;
}
