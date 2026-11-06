import type { IStreamingHandlerConfig } from './i-streaming-handler-config.js';

/**
 * The top-level `streaming` section of `stainless.yml`: the SDK-wide server-sent-event handlers
 * (F14).
 */
export interface IStreamingConfig {
  /** The handlers, in the order they are tried; the first match wins. */
  readonly on_event?: readonly IStreamingHandlerConfig[];
}
