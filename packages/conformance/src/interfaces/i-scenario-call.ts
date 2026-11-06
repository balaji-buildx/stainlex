import type { JsonValue } from '@stainlex/config';

import type { CallMode } from '../enums/call-mode.enum.js';

/**
 * One call the driver makes through the generated client.
 */
export interface IScenarioCall {
  /**
   * The config path, joined with dots: resource keys, then the method key (`cards.transactions.list`).
   * A client-level method is its key alone.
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
}
