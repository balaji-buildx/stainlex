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
  /** Arguments by parameter wire name. */
  args?: Record<string, JsonValue>;
  /** Per-request options by config spelling. */
  requestOptions?: Record<string, JsonValue>;
  /** How the call is made and what is reported. */
  mode: CallMode;
  /** Required exactly when `mode` is `abortAfterMs`. */
  abortAfterMs?: number;
  /** Required exactly when `mode` is `concurrent`; 2 or more. */
  concurrency?: number;
}
