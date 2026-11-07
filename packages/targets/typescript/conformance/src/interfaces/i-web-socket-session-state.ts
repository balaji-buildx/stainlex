import type { JsonValue } from './i-json-value';

/**
 * What a `webSocketSession` call has read so far; reported as its result once the connection has
 * closed. Unconfirmed name.
 */
export interface IWebSocketSessionState {
  /** The server events of every `message` item, in order. */
  received: JsonValue[];
  /** The code of the `close` item; `null` until it arrives. */
  closeCode: number | null;
  /** How many `reconnected` items arrived. */
  reconnects: number;
  /** How many `reconnecting` items arrived that no `waitForReconnecting` step has waited for yet. */
  unawaitedReconnectings: number;
  /** Whether the iteration has ended, with a `close` item or without one. */
  isClosed: boolean;
}
