import { MonitorFailureKind } from '../enums/monitor-failure-kind.enum.js';
import type { IMonitorHttpExchange } from '../interfaces/i-monitor-http-exchange.js';
import type { IMonitorHttpRequest } from '../interfaces/i-monitor-http-request.js';
import type { IHttpRequester } from '../ports/http-requester.port.js';
import { failedExchange } from '../services/node.http-requester.js';

/** The hosts a spec may reach, besides the stubbed names. */
const loopbackHosts: ReadonlySet<string> = new Set(['127.0.0.1', 'localhost']);
/** The reserved suffix (RFC 6761) of the names a spec answers from its stub table. */
const stubbedSuffix = '.monitor.invalid';

/**
 * Wraps a real requester so no spec reaches a real host: every monitor spec builds its requester through it.
 *
 * @remarks
 * A host other than `127.0.0.1` and `localhost` is refused before anything resolves. A `.monitor.invalid` name is
 * answered from the stub table, rewritten to `127.0.0.1:<port>` of a scripted server; an unmapped one is a
 * `network` failure. The request's `allowedHosts` keep only loopback hosts, so a redirect can never lead the inner
 * requester to a real host.
 */
export class LoopbackOnlyHttpRequester implements IHttpRequester {
  /**
   * @param inner - the requester that sends the loopback requests, normally `NodeHttpRequester`.
   * @param stubPorts - each `.monitor.invalid` host name to the port of its scripted server.
   */
  constructor(
    private readonly inner: IHttpRequester,
    private readonly stubPorts: ReadonlyMap<string, number> = new Map(),
  ) {}

  /**
   * Sends a loopback or stubbed request, and refuses any other.
   *
   * @param request - the resolved request.
   * @param signal - aborts the exchange.
   * @returns the inner exchange, or a `network` failure for a refused or unmapped host.
   */
  async send(request: IMonitorHttpRequest, signal: AbortSignal): Promise<IMonitorHttpExchange> {
    const url = new URL(request.url);
    const loopbackRequest = {
      ...request,
      allowedHosts: request.allowedHosts.filter((host) =>
        loopbackHosts.has(new URL(`http://${host}`).hostname),
      ),
    };
    if (loopbackHosts.has(url.hostname)) {
      return this.inner.send(loopbackRequest, signal);
    }
    const stubPort = url.hostname.endsWith(stubbedSuffix)
      ? this.stubPorts.get(url.hostname)
      : undefined;
    if (stubPort === undefined) {
      const reason = url.hostname.endsWith(stubbedSuffix)
        ? `no stub for ${url.hostname}`
        : `spec requester refuses non-loopback host ${url.hostname}`;
      return failedExchange(0, MonitorFailureKind.network, reason);
    }
    url.hostname = '127.0.0.1';
    url.port = String(stubPort);
    return this.inner.send({ ...loopbackRequest, url: url.toString() }, signal);
  }
}
