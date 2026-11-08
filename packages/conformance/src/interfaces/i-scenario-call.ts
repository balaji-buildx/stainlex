import type { JsonValue } from '@stainlex/config';

import type { CallMode } from '../enums/call-mode.enum.js';
import type { IWebSocketStep } from './i-web-socket-step.js';
import type { IWebhookSigning } from './i-webhook-signing.js';

/**
 * One call the driver makes through the generated client.
 */
export interface IScenarioCall {
  /**
   * The config path, joined with dots: resource keys, then the method key (`cards.transactions.list`).
   * A client-level method is its key alone. A verb (`get`, `post`, `put`, `patch`, `delete`) that
   * names no method is an undocumented call through the client's helper of that name, with the
   * args `{path, body, query}` (F18 contract 3).
   */
  target: string;
  /**
   * Arguments by parameter wire name. A value `{ $file: IFileArgument }` is a file argument (M2b task
   * 64), which the scenario runner writes out and rewrites before the driver reads it.
   */
  args?: Record<string, JsonValue>;
  /** Per-request options by config spelling. */
  requestOptions?: Record<string, JsonValue>;
  /** How the call is made and what is reported. */
  mode: CallMode;
  /** Required exactly when `mode` is `abortAfterMs`. */
  abortAfterMs?: number;
  /** Required exactly when `mode` is `concurrent`; 2 or more. */
  concurrency?: number;
  /**
   * Allowed only when `mode` is `consumeStream`; 1 or more. The driver leaves the `for await` loop after
   * this many items, which aborts the request (F14 contract 8).
   */
  breakAfter?: number;
  /**
   * Allowed only when `mode` is `downloadToFile`; 1 or more. The driver stops writing the download
   * after this many bytes and aborts the call through its signal.
   */
  readBytes?: number;
  /**
   * Required exactly when `mode` is `webSocketSession`: the client's steps, run in order on the
   * target's WebSocket connection.
   */
  session?: IWebSocketStep[];
  /**
   * Allowed only when `mode` is `webSocketSession`: the session opens the target's browser class, the
   * one built on the platform's global `WebSocket`, instead of its Node class (task 78). A target whose
   * SDK writes no browser class is a fault, never the Node class.
   */
  browser?: true;
  /**
   * Allowed only when `mode` is `await`: the driver signs the payload and passes it, with the signed
   * headers, to a webhook-unwrap target as its `body` and `headers` (MB-16).
   */
  webhook?: IWebhookSigning;
  /**
   * How long the driver waits, in milliseconds, after the previous call settled before it starts
   * this one; a non-negative integer (harness tasks 10 and 15, X10). It lets a cached value, such as
   * an OAuth2 token, age between two calls on real time rather than a mock clock.
   */
  waitMs?: number;
}
