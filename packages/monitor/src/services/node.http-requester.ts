import type { IMonotonicClock } from '@stainlex/conformance';

import {
  maxRedirects,
  redirectStatuses,
  redirectPostToGetStatuses,
} from '../constants/monitor-defaults.constant.js';
import { MonitorFailureKind } from '../enums/monitor-failure-kind.enum.js';
import type { IMonitorHttpExchange } from '../interfaces/i-monitor-http-exchange.js';
import type { IMonitorHttpRequest } from '../interfaces/i-monitor-http-request.js';
import type { IHttpRequester } from '../ports/http-requester.port.js';

/** The headers that describe a body, dropped when a redirect re-sends the request as `GET` (the Fetch standard). */
const bodyHeaderNames: ReadonlySet<string> = new Set([
  'content-encoding',
  'content-language',
  'content-length',
  'content-location',
  'content-type',
]);

/**
 * The production adapter of the `IHttpRequester` port: one `fetch` per send (F48, design §3.2, appendix D.1).
 *
 * @remarks
 * Redirects are followed by hand (`redirect: 'manual'`), at most {@link maxRedirects}, and only to the request's
 * own host or one of its `allowedHosts`, never from https to http; any other redirect fails as `network` with a
 * reason naming the refused host, so a step's headers never reach a host the check does not name, nor travel in clear
 * text (final review C-I1; whether Runscope follows redirects is UNCONFIRMED). A request's `redirectListener` hears each
 * allowed target before it is fetched. The step timeout is an `AbortSignal` joined with the caller's and covers every hop, the body is
 * read fully inside the timed exchange, `timeMs` is whole milliseconds, and a refused connection, a failed lookup or
 * a timeout is the exchange's `failure`, never a rejection.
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
    const elapsedMs = (): number => Math.round(this.monotonicClock.nowMs() - startMs);
    try {
      const response = await this.fetchWithinHosts(request, AbortSignal.any([signal, timeout]));
      if (typeof response === 'string') {
        return failedExchange(elapsedMs(), MonitorFailureKind.network, response);
      }
      const body = new Uint8Array(await response.arrayBuffer());
      return {
        status: response.status,
        headers: Object.fromEntries(response.headers),
        body,
        timeMs: elapsedMs(),
        failure: null,
      };
    } catch (error) {
      if (timeout.aborted) {
        return failedExchange(
          elapsedMs(),
          MonitorFailureKind.timeout,
          `no response in ${request.timeoutMs} ms`,
        );
      }
      return failedExchange(
        elapsedMs(),
        MonitorFailureKind.network,
        describeNetworkFailure(error instanceof Error ? error : null),
      );
    }
  }

  /**
   * Sends the request and follows each redirect whose target host is allowed.
   *
   * @param request - the resolved request; its own host and `allowedHosts` are the hosts a redirect may reach.
   * @param signal - the caller's signal joined with the step timeout.
   * @returns the final response, or the reason the chain was refused: an https to http downgrade (even to the same
   *   host), a foreign host or too many redirects.
   */
  private async fetchWithinHosts(
    request: IMonitorHttpRequest,
    signal: AbortSignal,
  ): Promise<Response | string> {
    const hosts = new Set([new URL(request.url).host, ...request.allowedHosts]);
    let hop: IMonitorHttpRequest = request;
    for (let redirects = 0; ; redirects += 1) {
      const response = await fetch(hop.url, {
        method: hop.method,
        headers: hop.headers,
        body: hop.body,
        redirect: 'manual',
        signal,
      });
      const location = response.headers.get('location');
      if (!redirectStatuses.has(response.status) || location === null) {
        return response;
      }
      await response.body?.cancel();
      const target = new URL(location, hop.url);
      const refusal = toRedirectRefusal(hop.url, target, hosts);
      if (refusal !== null) {
        return refusal;
      }
      if (redirects === maxRedirects) {
        return `more than ${maxRedirects} redirects`;
      }
      hop = announceRedirect(toRedirectedRequest(hop, response.status, target.toString()));
    }
  }
}

/**
 * Why a redirect may not be followed.
 *
 * @param fromUrl - the URL that was redirected.
 * @param target - the redirect's absolute target.
 * @param hosts - the request's own host and its allowed hosts.
 * @returns the reason for an https to http downgrade (even to the same host) or a host outside `hosts`; `null` when
 *   the redirect may be followed.
 */
function toRedirectRefusal(
  fromUrl: string,
  target: URL,
  hosts: ReadonlySet<string>,
): string | null {
  if (new URL(fromUrl).protocol === 'https:' && target.protocol === 'http:') {
    return `redirect from https to http refused: ${target.host}`;
  }
  return hosts.has(target.host)
    ? null
    : `redirect to ${target.host} refused: the check does not name that host`;
}

/**
 * Tells the request's redirect listener, if it has one, that the redirect is about to be followed.
 *
 * @param request - the request the redirect leads to, already checked against the allowed hosts.
 * @returns the same request, to send next.
 */
function announceRedirect(request: IMonitorHttpRequest): IMonitorHttpRequest {
  request.redirectListener?.onRedirect(request.url);
  return request;
}

/**
 * The request a redirect leads to: the same request at the new URL, re-sent as `GET` with no body or body headers
 * after a 303, or after a 301 or 302 of a `POST`, as `fetch` does.
 *
 * @param request - the request that was redirected.
 * @param status - the redirect status.
 * @param url - the absolute target URL.
 * @returns the request to send next.
 */
function toRedirectedRequest(
  request: IMonitorHttpRequest,
  status: number,
  url: string,
): IMonitorHttpRequest {
  const isToGet =
    (status === 303 && request.method !== 'HEAD') ||
    (redirectPostToGetStatuses.has(status) && request.method === 'POST');
  if (!isToGet) {
    return { ...request, url };
  }
  const headers = Object.fromEntries(
    Object.entries(request.headers).filter(([name]) => !bodyHeaderNames.has(name.toLowerCase())),
  );
  return { ...request, url, method: 'GET', headers, body: null };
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
