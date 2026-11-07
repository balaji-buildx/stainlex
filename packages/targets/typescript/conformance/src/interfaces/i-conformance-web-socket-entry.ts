/**
 * Where an SDK's WebSocket class for one target lives (M2b task 66 writes it into the name map).
 *
 * @remarks
 * Read from a method's name-map entry through a narrowing guard, because writer-kit's
 * `IConformanceMethodName` gains `webSocketEntry` only in task 66; until then the drift check would
 * refuse the key on the template's copy. Task 66 moves it onto `IConformanceMethodName` with its drift
 * entry.
 */
export interface IConformanceWebSocketEntry {
  /** The module's path below `build/sdk/src`, without extension, for example `resources/realtime/ws`. */
  modulePath: string;
  /** The class the module exports, for example `RealtimeWS`. */
  className: string;
}
