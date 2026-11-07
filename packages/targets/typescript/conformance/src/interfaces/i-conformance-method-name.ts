import type { ConformanceCallShape } from '../conformance-call-shape';
import type { IConformanceWebSocketEntry } from './i-conformance-web-socket-entry';

/**
 * How the driver reaches one SDK method from its neutral name, and how it lays out the arguments.
 *
 * @remarks
 * Mirrors writer-kit's `IConformanceMethodName` (see `i-conformance-name-pair.ts`).
 */
export interface IConformanceMethodName {
  /** The neutral target: resource keys, then the method key, joined with dots. */
  neutral: string;
  /** The member names from the client to the method, the method's own name last. */
  memberPath: string[];
  /** The wire names of the arguments passed positionally, in the method's parameter order. */
  positionalArguments: string[];
  /** Whether the method takes a params object after its positional arguments. */
  hasParamsArgument: boolean;
  /** How the driver calls the entry: an HTTP method, a webhook-unwrap method or a WebSocket class. */
  callShape: ConformanceCallShape;
  /** Whether the method takes the request options as its last argument; only `request` entries do. */
  hasRequestOptionsArgument: boolean;
  /** Where the WebSocket class lives, exactly for a `webSocket` entry; `null` for every other shape. */
  webSocketEntry: IConformanceWebSocketEntry | null;
  /**
   * Where the browser WebSocket class lives, the one built on the platform's global `WebSocket`, for a
   * `webSocket` entry whose SDK writes one; `null` otherwise. A `browser: true` session uses it
   * (task 78).
   */
  browserWebSocketEntry: IConformanceWebSocketEntry | null;
}
