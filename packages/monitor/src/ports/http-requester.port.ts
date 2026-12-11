import type { IMonitorHttpExchange } from '../interfaces/i-monitor-http-exchange.js';
import type { IMonitorHttpRequest } from '../interfaces/i-monitor-http-request.js';

/**
 * Makes one HTTP exchange for a check step, timed (F48, design §3.2, appendix D.1).
 *
 * @remarks
 * Production binds `NodeHttpRequester` (task 913); specs build theirs through `LoopbackOnlyHttpRequester`, so no
 * spec reaches a real host. The Slack notifier and the Runscope API client send through the same port.
 */
export interface IHttpRequester {
  /**
   * Sends one request and reads the whole response.
   *
   * @param request - the resolved request.
   * @param signal - aborts the exchange, as a stop of the run does.
   * @returns the exchange; a refused connection, a failed lookup or a timeout is its `failure`, never a rejection.
   */
  send(request: IMonitorHttpRequest, signal: AbortSignal): Promise<IMonitorHttpExchange>;
}
