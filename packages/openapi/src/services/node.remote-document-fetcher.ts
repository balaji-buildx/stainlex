import type { IncomingMessage } from 'node:http';
import { get, type RequestOptions } from 'node:https';

import { remoteReferenceLimits } from '../constants/remote-reference-limits.constant.js';
import { RemoteFetchFailedException } from '../exceptions/remote-fetch-failed.exception.js';
import type { IRemoteDocument } from '../interfaces/i-remote-document.js';
import type { IRemoteFetchHop } from '../interfaces/i-remote-fetch-hop.js';
import type { IRemoteDocumentFetcher } from '../ports/remote-document-fetcher.port.js';

/** The statuses whose `Location` is followed. */
const redirectStatuses: readonly number[] = [301, 302, 303, 307, 308];

/**
 * The production `IRemoteDocumentFetcher`: `node:https` `get`, HTTPS only, within
 * `remoteReferenceLimits`.
 *
 * @remarks
 * Stainlex's only network access (D35, P8), so every rule is enforced here rather than trusted to
 * the platform:
 * - `https:` is checked before the first request and again on every redirect hop, which is
 *   followed by hand so a hop to `http:` (or `file:`, `data:`) is refused before it is made.
 * - The body is counted while it streams and the response destroyed past `maxBytes`;
 *   `Content-Length` is never read.
 * - One timer covers the whole fetch, every hop included, and aborts the request in flight. The
 *   fetch's signal is aborted again once it settles, so no request it made outlives it.
 * - Each request gets its own connection (`agent: false`), so nothing is kept alive after a run.
 * - Certificates are always verified. `ca` adds a trusted root (the tests' self-signed server);
 *   `null` keeps Node's default roots.
 * `node:https` rather than global `fetch`, which cannot take an injected `ca` without a new
 * dependency.
 */
export class NodeRemoteDocumentFetcher implements IRemoteDocumentFetcher {
  /**
   * @param ca - a PEM certificate to trust besides Node's default roots, or `null` for those alone.
   */
  constructor(private readonly ca: string | null) {}

  async fetch(url: string): Promise<IRemoteDocument> {
    const controller = new AbortController();
    const timer = setTimeout(() => {
      controller.abort();
    }, remoteReferenceLimits.timeoutMs);
    try {
      return await this.followRedirects(url, controller.signal);
    } finally {
      clearTimeout(timer);
      controller.abort();
    }
  }

  /**
   * Requests the URL, then each redirect in turn, until one answers with a body.
   */
  private async followRedirects(url: string, signal: AbortSignal): Promise<IRemoteDocument> {
    let hopUrl = this.toHttpsUrl(url, url, undefined);
    for (let redirects = 0; redirects <= remoteReferenceLimits.maxRedirects; redirects += 1) {
      const hop = await this.fetchHop(url, hopUrl, signal);
      if (hop.redirectUrl === null) {
        return { url, finalUrl: hopUrl.href, rawBytes: hop.rawBytes };
      }
      hopUrl = hop.redirectUrl;
    }
    throw new RemoteFetchFailedException(
      url,
      `reaching it took more than ${remoteReferenceLimits.maxRedirects} redirects`,
    );
  }

  /**
   * Makes one request: a redirect status gives the next URL, a success gives the body, anything
   * else fails.
   *
   * @remarks
   * A redirect's or failure's body is never read: the response is destroyed at once, closing the
   * connection, so a server cannot keep streaming an unbounded body after the head is known.
   */
  private async fetchHop(url: string, hopUrl: URL, signal: AbortSignal): Promise<IRemoteFetchHop> {
    const response = await this.openResponse(url, hopUrl, signal);
    const status = response.statusCode ?? 0;
    const { location } = response.headers;
    if (redirectStatuses.includes(status) && location !== undefined) {
      response.destroy();
      return {
        redirectUrl: this.toHttpsUrl(url, location, hopUrl.href),
        rawBytes: new Uint8Array(),
      };
    }
    if (status < 200 || status > 299) {
      response.destroy();
      throw new RemoteFetchFailedException(url, `${hopUrl.href} answered HTTP ${status}`);
    }
    return { redirectUrl: null, rawBytes: await this.readBody(url, response, signal) };
  }

  /**
   * Sends the request and waits for the response's head.
   */
  private openResponse(url: string, hopUrl: URL, signal: AbortSignal): Promise<IncomingMessage> {
    const options: RequestOptions = { agent: false, signal };
    if (this.ca !== null) {
      options.ca = this.ca;
    }
    return new Promise((resolve, reject) => {
      get(hopUrl, options, resolve).on('error', (error) => {
        reject(this.toFailure(url, error, signal));
      });
    });
  }

  /**
   * Reads the body, counting bytes as they arrive and destroying the response past `maxBytes`.
   */
  private readBody(
    url: string,
    response: IncomingMessage,
    signal: AbortSignal,
  ): Promise<Uint8Array> {
    const { maxBytes } = remoteReferenceLimits;
    const chunks: Buffer[] = [];
    let byteCount = 0;
    return new Promise((resolve, reject) => {
      response.on('data', (chunk: Buffer) => {
        byteCount += chunk.byteLength;
        if (byteCount > maxBytes) {
          const reason = `the body is larger than ${maxBytes} bytes`;
          response.destroy(new RemoteFetchFailedException(url, reason));
          return;
        }
        chunks.push(chunk);
      });
      response.on('end', () => {
        resolve(Buffer.concat(chunks));
      });
      response.on('error', (error) => {
        reject(this.toFailure(url, error, signal));
      });
      response.on('close', () => {
        reject(this.toFailure(url, new Error('the connection closed early'), signal));
      });
    });
  }

  /**
   * Parses a URL, against a base for a redirect's `Location`, and refuses anything but `https:`.
   *
   * @throws RemoteFetchFailedException when it is not a URL or not `https:`.
   */
  private toHttpsUrl(url: string, value: string, base: string | undefined): URL {
    let parsed: URL;
    try {
      parsed = new URL(value, base);
    } catch {
      throw new RemoteFetchFailedException(url, `'${value}' is not a URL`);
    }
    if (parsed.protocol !== 'https:') {
      throw new RemoteFetchFailedException(
        url,
        `${parsed.href} is not an https URL, and only https URLs are fetched`,
      );
    }
    return parsed;
  }

  /**
   * Names why a request or response failed: the limit that stopped it, the timeout, or what the
   * network said.
   */
  private toFailure(url: string, error: Error, signal: AbortSignal): RemoteFetchFailedException {
    if (error instanceof RemoteFetchFailedException) {
      return error;
    }
    if (signal.aborted) {
      return new RemoteFetchFailedException(
        url,
        `the server did not answer in full within ${remoteReferenceLimits.timeoutMs} ms`,
      );
    }
    return new RemoteFetchFailedException(url, error.message);
  }
}
