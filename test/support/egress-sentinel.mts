import { subscribe, unsubscribe } from 'node:diagnostics_channel';
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import type { AddressInfo, Socket } from 'node:net';

import type {
  IClientSocketMessage,
  IEgressAttempt,
  IEgressSentinel,
} from './interfaces/i-egress-sentinel.js';

/** The host the proxy binds to: loopback only. */
const loopbackHost = '127.0.0.1';

/** The channel Node publishes every client socket on, before it connects. */
const clientSocketChannel = 'net.client.socket';

/** The hosts a request may name and still stay on this machine. */
const loopbackNames: readonly string[] = ['localhost', '::1', '[::1]'];

/**
 * Tells whether a host or an IP address is on the loopback interface.
 *
 * @param host - a name or an address, as a client named it.
 * @returns whether it is `localhost`, `::1` or in `127.0.0.0/8`.
 */
export function isLoopbackHost(host: string): boolean {
  return loopbackNames.includes(host) || /^127\.\d+\.\d+\.\d+$/u.test(host);
}

/**
 * Starts the egress sentinel: a recording proxy for child processes and a watch on the test
 * process's own sockets. Neither forwards anything, so a request beyond localhost is recorded and
 * fails; it is never sent.
 *
 * @returns the started sentinel.
 * @remarks
 * - Child processes see the proxy only through {@link IEgressSentinel.environment}; a child the
 *   process runner starts with an isolated environment (`PATH`, `SYSTEMROOT`, `TEMP`, `TMP`) does not
 *   get it. Those are the local git and checker commands, which name no host.
 * - The process watch subscribes to `net.client.socket` and records each socket's DNS `lookup` host
 *   and each `connectionAttempt` address, so a lookup that fails is recorded too.
 */
export async function startEgressSentinel(): Promise<IEgressSentinel> {
  const attempts: IEgressAttempt[] = [];
  let loopbackConnectionCount = 0;
  const watchSocket = (message: unknown): void => {
    const { socket } = message as IClientSocketMessage;
    socket.once(
      'lookup',
      (_error: Error | null, _address: string, _family: number, host: string) => {
        if (!isLoopbackHost(host)) {
          attempts.push({ source: 'process', target: host });
        }
      },
    );
    socket.once('connectionAttempt', (ip: string) => {
      if (isLoopbackHost(ip)) {
        loopbackConnectionCount += 1;
        return;
      }
      attempts.push({ source: 'process', target: ip });
    });
  };
  subscribe(clientSocketChannel, watchSocket);
  const server = createServer((request: IncomingMessage, response: ServerResponse) => {
    attempts.push({ source: 'proxy', target: request.url ?? '' });
    response.writeHead(403).end();
  });
  server.on('connect', (request: IncomingMessage, socket: Socket) => {
    attempts.push({ source: 'proxy', target: request.url ?? '' });
    socket.end('HTTP/1.1 403 Forbidden\r\n\r\n');
  });
  await new Promise<void>((resolve) => server.listen(0, loopbackHost, resolve));
  const proxyUrl = `http://${loopbackHost}:${String((server.address() as AddressInfo).port)}`;
  const noProxy = `${loopbackHost},localhost,::1`;
  return {
    proxyUrl,
    environment: {
      HTTP_PROXY: proxyUrl,
      HTTPS_PROXY: proxyUrl,
      ALL_PROXY: proxyUrl,
      http_proxy: proxyUrl,
      https_proxy: proxyUrl,
      all_proxy: proxyUrl,
      NO_PROXY: noProxy,
      no_proxy: noProxy,
    },
    attempts,
    get loopbackConnectionCount(): number {
      return loopbackConnectionCount;
    },
    clear: (): void => {
      attempts.length = 0;
    },
    stop: async (): Promise<void> => {
      unsubscribe(clientSocketChannel, watchSocket);
      server.closeAllConnections();
      await new Promise<void>((resolve) => server.close(() => resolve()));
    },
  };
}
