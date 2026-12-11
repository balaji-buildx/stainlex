import type { IMonitorHttpRequest } from './i-monitor-http-request.js';

/**
 * What building one request step produced: the request to send, or the names that stopped it.
 */
export interface IBuiltRequest {
  /** The request with every template resolved; `null` when any name was unresolved. */
  request: IMonitorHttpRequest | null;
  /** Names no source held, each once, in order of first appearance; `env.NAME` for an environment read. */
  unresolvedNames: readonly string[];
}
