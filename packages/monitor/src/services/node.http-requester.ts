import type { IMonotonicClock } from '@stainlex/conformance';

import { MonitorFailureKind } from '../enums/monitor-failure-kind.enum.js';
import type { IMonitorHttpExchange } from '../interfaces/i-monitor-http-exchange.js';
import type { IMonitorHttpRequest } from '../interfaces/i-monitor-http-request.js';
import type { IHttpRequester } from '../ports/http-requester.port.js';

/**
 * The production adapter of the `IHttpRequester` port: one `fetch` per send (F48, design §3.2, appendix D.1).
 *
 * @remarks
 * Redirects are followed (`redirect: 'follow'`); whether Runscope follows them is UNCONFIRMED. The step timeout
 * is an `AbortSignal` joined with the caller's, the body is read fully inside the timed exchange, and a refused
 * connection, a failed lookup or a timeout is the exchange's `failure`, never a rejection.
 */
export class NodeHttpRequester implements IHttpRequester {
  /**
   * @param monotonicClock - times each exchange, so a wall-clock change never skews `timeMs`.
   */
  constructor(private readonly monotonicClock: IMonotonicClock) {}

  /**
   * Sends one request and reads the whole response.
   *
   * @param request - the resolved request.
   * @param signal - aborts the exchange, as a stop of the run does.
   * @returns the exchange; its `failure` is set, and its response fields empty, when no response arrived.
   */
  async send(request: IMonitorHttpRequest, signal: AbortSignal): Promise<IMonitorHttpExchange> {
    const timeout = AbortSignal.timeout(request.timeoutMs);
    const startMs = this.monotonicClock.nowMs();
    try {
      const response = await fetch(request.url, {
        method: request.method,
        headers: request.headers,
        body: request.body,
        redirect: 'follow',
        signal: AbortSignal.any([signal, timeout]),
      });
      const body = new Uint8Array(await response.arrayBuffer());
      return {
        status: response.status,
        headers: Object.fromEntries(response.headers),
        body,
        timeMs: this.monotonicClock.nowMs() - startMs,
        failure: null,
      };
    } catch (error) {
      const timeMs = this.monotonicClock.nowMs() - startMs;
      if (timeout.aborted) {
        return failedExchange(
          timeMs,
          MonitorFailureKind.timeout,
          `no response in ${request.timeoutMs} ms`,
        );
      }
      return failedExchange(
        timeMs,
        MonitorFailureKind.network,
        describeNetworkFailure(error instanceof Error ? error : null),
      );
    }
  }
}

/**
 * Builds the exchange of a request that got no response.
 *
 * @param timeMs - how long the attempt took, in milliseconds.
 * @param kind - `timeout` or `network`.
 * @param reason - the one-line reason.
 * @returns an exchange with no response and the failure set.
 */
export function failedExchange(
  timeMs: number,
  kind: MonitorFailureKind,
  reason: string,
): IMonitorHttpExchange {
  return { status: 0, headers: {}, body: new Uint8Array(0), timeMs, failure: { kind, reason } };
}

/**
 * Names why a `fetch` rejected, using the underlying system error code when undici gives one.
 *
 * @param error - the rejection of `fetch` or of reading its body; `null` when it was not an `Error`.
 * @returns one line, such as `fetch failed: ECONNREFUSED`.
 */
function describeNetworkFailure(error: Error | null): string {
  if (error === null) {
    return 'network failure';
  }
  const code =
    error.cause instanceof Error && 'code' in error.cause ? String(error.cause.code) : '';
  return code === '' ? error.message : `${error.message}: ${code}`;
}
