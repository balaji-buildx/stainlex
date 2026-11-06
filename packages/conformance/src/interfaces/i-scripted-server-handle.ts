import type { IRecordedRequest } from './i-recorded-request.js';

/**
 * A running scripted server, as the scenario runner sees it.
 */
export interface IScriptedServerHandle {
  /** The server's origin without a trailing slash, `http://127.0.0.1:<port>`. */
  origin: string;
  /**
   * @returns every request received so far, in arrival order, unmatched ones included. A copy, so a
   *   later request never changes a list already returned. An entry whose body is still arriving has
   *   `body: ''`.
   */
  listRecordedRequests(): readonly IRecordedRequest[];
  /** Stops the server and resolves once it has closed. */
  stop(): Promise<void>;
}
