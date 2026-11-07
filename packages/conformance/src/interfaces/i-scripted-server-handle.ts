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
  /**
   * Waits until every chunked response that is open has closed and written its `responseEnd` and
   * `chunksWritten` to the log, and every accepted WebSocket has closed and written its
   * `webSocketMessages` and `closeCode`, so the log read that follows is complete.
   *
   * @param timeoutMs - the longest to wait.
   * @returns `true` once every open chunked response and WebSocket has closed, `false` if `timeoutMs`
   *   passed first. On `false` the still-open entries keep `responseEnd: null` or `closeCode: null`;
   *   the caller must treat that as a failure, never as a pass.
   */
  settle(timeoutMs: number): Promise<boolean>;
  /**
   * Stops the server and resolves once it has closed.
   *
   * @remarks
   * A chunked response still open when `stop` runs is destroyed, and its entry records
   * `closedByClient`; an accepted WebSocket still open is terminated, and its entry records 1006.
   * Callers that read the log call `settle` first, so this never decides a result.
   */
  stop(): Promise<void>;
}
