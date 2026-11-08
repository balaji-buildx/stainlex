import type { IConformanceWebSocketEntry } from './i-conformance-web-socket-entry';
import type { IRunEnvironment } from './i-run-environment';
import type { SdkWebSocketOptions } from './i-sdk-web-socket';
import type { IWebSocketStep } from './i-web-socket-step';

/**
 * A `webSocketSession` call resolved against the name map and ready to run. Unconfirmed name.
 */
export interface IPreparedWebSocketSession {
  /** The neutral target, for the faults. */
  target: string;
  /** The built client, the WebSocket class's first argument. */
  client: object;
  /** Where the target's WebSocket class lives. */
  entry: IConformanceWebSocketEntry;
  /** The mapped request options, `reconnect` replaced by its handler. */
  options: SdkWebSocketOptions;
  /** The client's steps. */
  steps: readonly IWebSocketStep[];
  /** How the class's module is imported. */
  environment: IRunEnvironment;
}
