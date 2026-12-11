import type { IMonitorHttpExchange } from '../interfaces/i-monitor-http-exchange.js';
import { MonitorCommandNotBuiltException } from '../exceptions/monitor-command-not-built.exception.js';
import type { IHttpRequester } from '../ports/http-requester.port.js';

/**
 * The `IHttpRequester` binding until task 913 binds `NodeHttpRequester`: every method raises {@link MonitorCommandNotBuiltException}.
 *
 * @remarks
 * Core's `monitor.wiring.ts` binds it, and its task deletes it when it binds the real adapter (pre-flight C3).
 */
export class NotBuiltHttpRequester implements IHttpRequester {
  /**
   * Refuses to send.
   *
   * @returns a promise rejected with {@link MonitorCommandNotBuiltException}.
   */
  send(): Promise<IMonitorHttpExchange> {
    return Promise.reject(new MonitorCommandNotBuiltException('HTTP requester'));
  }
}
