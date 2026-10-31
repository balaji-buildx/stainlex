import { readFileSync } from 'node:fs';
import type { ServerResponse } from 'node:http';
import { createServer, type Server } from 'node:https';
import type { AddressInfo } from 'node:net';

import { afterEach, describe, expect, it, vi } from 'vitest';

import { remoteReferenceLimits } from '../constants/remote-reference-limits.constant.js';
import { RemoteFetchFailedException } from '../exceptions/remote-fetch-failed.exception.js';
import { NodeRemoteDocumentFetcher } from './node.remote-document-fetcher.js';

const tlsDirectory = new URL('../../../../test/fixtures/tls/', import.meta.url);
const certificate = readFileSync(new URL('test-server.cert.pem', tlsDirectory), 'utf8');
const privateKey = readFileSync(new URL('test-server.key.pem', tlsDirectory), 'utf8');

interface ITestServer {
  /** The server's origin, `https://127.0.0.1:<port>`. */
  origin: string;
  /** Every request path the server received, in order. */
  requestedPaths: string[];
  /** How many TCP connections were opened to the server, TLS completed or not. */
  connectionCount: () => number;
}

const openServers: Server[] = [];

/**
 * Starts a local HTTPS server with the test-only self-signed certificate.
 *
 * @param answer - writes the response to each request.
 * @returns the server's origin, the paths it is asked for and its connection count.
 */
async function startServer(
  answer: (path: string, response: ServerResponse) => void,
): Promise<ITestServer> {
  const requestedPaths: string[] = [];
  const server = createServer({ cert: certificate, key: privateKey }, (request, response) => {
    const path = request.url ?? '';
    requestedPaths.push(path);
    answer(path, response);
  });
  let connections = 0;
  server.on('connection', () => {
    connections += 1;
  });
  openServers.push(server);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address() as AddressInfo;
  return {
    origin: `https://127.0.0.1:${port}`,
    requestedPaths,
    connectionCount: () => connections,
  };
}

/**
 * Runs a fetch expected to fail and returns its exception.
 *
 * @param fetching - the fetch.
 * @returns the `RemoteFetchFailedException` it rejected with.
 */
async function captureFailure(fetching: Promise<unknown>): Promise<RemoteFetchFailedException> {
  const failure: unknown = await fetching.then(
    () => null,
    (error: unknown) => error,
  );
  if (!(failure instanceof RemoteFetchFailedException)) {
    throw new Error(`expected a RemoteFetchFailedException, got ${String(failure)}`);
  }
  return failure;
}

afterEach(async () => {
  vi.useRealTimers();
  await Promise.all(
    openServers.splice(0).map(
      (server) =>
        new Promise<void>((resolve) => {
          server.closeAllConnections();
          server.close(() => resolve());
        }),
    ),
  );
});

describe('NodeRemoteDocumentFetcher', () => {
  const fetcher = new NodeRemoteDocumentFetcher(certificate);

  it('fetches an https document through a redirect, trusting the injected ca', async () => {
    const server = await startServer((path, response) => {
      if (path === '/moved.yaml') {
        response.writeHead(302, { location: '/x.yaml' }).end();
        return;
      }
      response.end('Card:\n  type: object\n');
    });

    const document = await fetcher.fetch(`${server.origin}/moved.yaml`);

    expect(document.url).toBe(`${server.origin}/moved.yaml`);
    expect(document.finalUrl).toBe(`${server.origin}/x.yaml`);
    expect(Buffer.from(document.rawBytes).toString('utf8')).toBe('Card:\n  type: object\n');
    expect(server.requestedPaths).toEqual(['/moved.yaml', '/x.yaml']);
  });

  it('refuses a certificate it was not told to trust', async () => {
    const server = await startServer((_path, response) => response.end('{}'));

    const failure = await captureFailure(
      new NodeRemoteDocumentFetcher(null).fetch(`${server.origin}/x.yaml`),
    );

    expect(failure.url).toBe(`${server.origin}/x.yaml`);
    expect(failure.reason).toMatch(/certificate/i);
    expect(server.requestedPaths).toEqual([]);
  });

  it('an https URL redirecting to http is refused', async () => {
    let plainOrigin = '';
    const server = await startServer((_path, response) => {
      response.writeHead(301, { location: `${plainOrigin}/x.yaml` }).end();
    });
    plainOrigin = server.origin.replace('https:', 'http:');

    const failure = await captureFailure(fetcher.fetch(`${server.origin}/x.yaml`));

    expect(failure.reason).toContain(`${plainOrigin}/x.yaml`);
    expect(failure.reason).toContain('only https');
    expect(server.requestedPaths).toEqual(['/x.yaml']);
    expect(server.connectionCount()).toBe(1);
  });

  it('http://… is refused before any fetch', async () => {
    const server = await startServer((_path, response) => response.end('{}'));
    const plainUrl = server.origin.replace('https:', 'http:');

    const failure = await captureFailure(fetcher.fetch(`${plainUrl}/x.yaml`));

    expect(failure.reason).toContain('only https');
    expect(server.connectionCount()).toBe(0);
    expect(server.requestedPaths).toEqual([]);
  });

  it(`stops after ${remoteReferenceLimits.maxRedirects} redirects`, async () => {
    const server = await startServer((path, response) => {
      response.writeHead(302, { location: `${path}x` }).end();
    });

    const failure = await captureFailure(fetcher.fetch(`${server.origin}/r`));

    expect(failure.reason).toContain(`${remoteReferenceLimits.maxRedirects} redirects`);
    expect(server.requestedPaths).toHaveLength(remoteReferenceLimits.maxRedirects + 1);
  });

  it('refuses an answer that is not a success', async () => {
    const server = await startServer((_path, response) => {
      response.writeHead(404).end('not here');
    });

    const failure = await captureFailure(fetcher.fetch(`${server.origin}/x.yaml`));

    expect(failure.reason).toContain('404');
  });

  it('a chunked body over maxBytes, with no Content-Length, is refused while it streams', async () => {
    // Node's HTTP client stops reading at a declared Content-Length, so an understated header can
    // never deliver extra bytes. The over-limit body that reaches the fetcher is one whose length
    // is not declared at all, which only counting while streaming stops.
    const chunk = Buffer.alloc(1_048_576, 0x61);
    const server = await startServer((_path, response) => {
      response.writeHead(200, { 'transfer-encoding': 'chunked' });
      for (let written = 0; written <= remoteReferenceLimits.maxBytes; written += chunk.length) {
        response.write(chunk);
      }
      response.end();
    });

    const failure = await captureFailure(fetcher.fetch(`${server.origin}/big.yaml`));

    expect(failure.reason).toContain(String(remoteReferenceLimits.maxBytes));
  });

  it.each([
    ['followed', '/x.yaml'],
    ['refused', 'http://127.0.0.1:1/x.yaml'],
  ])(
    'a %s redirect whose body never ends is closed once the fetch settles',
    async (_outcome, location) => {
      const chunk = Buffer.alloc(65_536, 0x61);
      let markClosed = (): void => undefined;
      const redirectClosed = new Promise<string>((resolve) => {
        markClosed = (): void => resolve('closed');
      });
      const server = await startServer((path, response) => {
        if (path !== '/endless') {
          response.end('{}');
          return;
        }
        response.writeHead(302, { location });
        const writer = setInterval(() => response.write(chunk), 1);
        response.on('close', () => {
          clearInterval(writer);
          markClosed();
        });
      });

      await fetcher.fetch(`${server.origin}/endless`).catch(() => null);
      const stillOpen = new Promise<string>((resolve) => {
        setTimeout(() => resolve('still streaming'), 2000).unref();
      });

      expect(await Promise.race([redirectClosed, stillOpen])).toBe('closed');
    },
  );

  it('a stalled server is cut at the timeout', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    let markRequested = (): void => undefined;
    const requested = new Promise<void>((resolve) => {
      markRequested = resolve;
    });
    const server = await startServer(() => markRequested());

    const fetching = captureFailure(fetcher.fetch(`${server.origin}/stalled.yaml`));
    await requested;
    vi.advanceTimersByTime(remoteReferenceLimits.timeoutMs);
    const failure = await fetching;

    expect(failure.reason).toContain(String(remoteReferenceLimits.timeoutMs));
  });
});
