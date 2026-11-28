import { createHash } from 'node:crypto';
import { createServer, request, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';

import type { IInjectedResponse } from '../interfaces/i-injected-response.js';
import type { IRecordedRequest } from '../interfaces/i-recorded-request.js';
import type { IScriptedExchange } from '../interfaces/i-scripted-exchange.js';
import type { IScriptedRequest } from '../interfaces/i-scripted-request.js';
import type { IScriptedResponse } from '../interfaces/i-scripted-response.js';
import { RecordingProxy } from './recording-proxy.js';

/** The fixed boundary of the scripted multipart body, so the recording never depends on chance. */
const scriptedBoundary = 'parity-scripted-boundary';

/** A multipart form with a text field and a file part, under {@link scriptedBoundary}. */
const scriptedMultipartBody = [
  `--${scriptedBoundary}`,
  'Content-Disposition: form-data; name="purpose"',
  '',
  'batch',
  `--${scriptedBoundary}`,
  'Content-Disposition: form-data; name="file"; filename="notes.txt"',
  'Content-Type: text/plain',
  '',
  'two lines\nof notes',
  `--${scriptedBoundary}--`,
  '',
].join('\r\n');

/** The request sent through the proxy whose upstream is closed. */
const unreachableRequest: IScriptedRequest = {
  method: 'GET',
  path: '/v1/models',
  headers: {},
  body: '',
};

/** The requests of the scripted exchange, one call each, as the TS parity cases send them. */
const scriptedCalls: ReadonlyArray<readonly [readonly IInjectedResponse[], IScriptedRequest]> = [
  [
    [],
    {
      method: 'POST',
      path: '/v1/messages?beta=true&a=1',
      headers: {
        'content-type': 'application/json',
        'x-parity-case': 'json',
        'x-multi': ['a', 'b'],
      },
      body: '{"model":"m","max_tokens":1}',
    },
  ],
  [[], { method: 'GET', path: '/v1/models?limit=2&after_id=x', headers: {}, body: '' }],
  [
    [],
    { method: 'PUT', path: '/v1/notes', headers: { 'content-type': 'text/plain' }, body: 'plain' },
  ],
  [
    [],
    {
      method: 'POST',
      path: '/v1/files',
      headers: { 'content-type': `multipart/form-data; boundary=${scriptedBoundary}` },
      body: scriptedMultipartBody,
    },
  ],
  [
    [
      { status: 429, headers: { 'retry-after': '0' }, body: '{"type":"error"}', delayMs: 0 },
      { status: 500, headers: {}, body: '{"type":"slow"}', delayMs: 10 },
    ],
    {
      method: 'POST',
      path: '/v1/retried',
      headers: { 'content-type': 'application/json' },
      body: '{}',
    },
  ],
];

/**
 * Starts a server on a free port of `127.0.0.1`.
 *
 * @param server - the server.
 * @returns its port.
 */
async function listenOnFreePort(server: Server): Promise<number> {
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const address: AddressInfo | string | null = server.address();
  return typeof address === 'object' && address !== null ? address.port : 0;
}

/**
 * Finds a free port by opening and closing a server on it.
 *
 * @returns the port.
 */
export async function findFreePort(): Promise<number> {
  const server = createServer();
  const port = await listenOnFreePort(server);
  await new Promise<void>((resolve) => server.close(() => resolve()));
  return port;
}

/**
 * Sends one request and reads the whole answer.
 *
 * @param origin - where to send it.
 * @param scripted - the request.
 * @returns the answer's status, content type and body.
 */
function send(origin: string, scripted: IScriptedRequest): Promise<IScriptedResponse> {
  const url = new URL(scripted.path, origin);
  return new Promise((resolve, reject) => {
    const outgoing = request(
      {
        host: url.hostname,
        port: url.port,
        method: scripted.method,
        path: `${url.pathname}${url.search}`,
        headers: scripted.headers,
      },
      (incoming) => {
        const chunks: Buffer[] = [];
        incoming.on('data', (chunk: Buffer) => chunks.push(chunk));
        incoming.on('end', () =>
          resolve({
            status: incoming.statusCode ?? 0,
            contentType: incoming.headers['content-type'] ?? null,
            body: Buffer.concat(chunks).toString('utf8'),
          }),
        );
      },
    );
    outgoing.on('error', reject);
    outgoing.end(scripted.body);
  });
}

/**
 * Starts the upstream the proxy forwards to: it answers every request with its own request line.
 *
 * @returns the server and its port.
 */
async function startEchoUpstream(): Promise<readonly [Server, number]> {
  const upstream = createServer((incoming, outgoing) => {
    incoming.resume();
    incoming.on('end', () => {
      outgoing.writeHead(200, { 'content-type': 'application/json' });
      outgoing.end(JSON.stringify({ echoed: `${incoming.method ?? ''} ${incoming.url ?? ''}` }));
    });
  });
  return [upstream, await listenOnFreePort(upstream)];
}

/**
 * Sends every scripted call through a proxy, one attempt per injected response plus the forwarded
 * one, then the unreachable request through a proxy whose upstream is closed.
 *
 * @param proxy - the proxy in front of the echoing upstream, and its origin.
 * @param closedProxy - the proxy in front of a closed port, and its origin.
 * @returns every call's recording and every answer, the unreachable answer's body left out because
 *   it names the closed port's error.
 */
async function sendScriptedCalls(
  proxy: readonly [RecordingProxy, string],
  closedProxy: readonly [RecordingProxy, string],
): Promise<IScriptedExchange> {
  const recordings: IRecordedRequest[][] = [];
  const responses: IScriptedResponse[] = [];
  for (const [injected, scripted] of scriptedCalls) {
    proxy[0].beginCall(injected);
    for (let attempt = 0; attempt <= injected.length; attempt += 1) {
      responses.push(await send(proxy[1], scripted));
    }
    recordings.push(proxy[0].takeRecording());
  }
  closedProxy[0].beginCall([]);
  const unreachable = await send(closedProxy[1], unreachableRequest);
  responses.push({ ...unreachable, body: '' });
  recordings.push(closedProxy[0].takeRecording());
  return { recordings, responses };
}

/**
 * Runs the scripted TS parity exchange through a recording proxy in front of an upstream that echoes
 * each request line: JSON, query sorting, a repeated header, no body, text, a multipart form, an
 * injected and a delayed answer, then a proxy whose upstream is closed.
 *
 * @returns the JSON of every call's recording and every answer, with each port written as `<port>`.
 */
export async function runScriptedExchange(): Promise<string> {
  const [upstream, upstreamPort] = await startEchoUpstream();
  const proxy = new RecordingProxy(new URL(`http://127.0.0.1:${String(upstreamPort)}`));
  const closedProxy = new RecordingProxy(
    new URL(`http://127.0.0.1:${String(await findFreePort())}`),
  );
  const ports = [await findFreePort(), await findFreePort()];
  try {
    const exchange = await sendScriptedCalls(
      [proxy, await proxy.listen(ports[0] ?? 0)],
      [closedProxy, await closedProxy.listen(ports[1] ?? 0)],
    );
    return [upstreamPort, ...ports].reduce(
      (written, port) => written.replaceAll(`:${String(port)}`, ':<port>'),
      JSON.stringify(exchange),
    );
  } finally {
    await proxy.close();
    await closedProxy.close();
    await new Promise<void>((resolve) => upstream.close(() => resolve()));
  }
}

/**
 * Hashes an exchange's JSON as the TS parity results are pinned: SHA-256.
 *
 * @param exchange - the JSON {@link runScriptedExchange} returns.
 * @returns the hex digest.
 */
export function hashExchange(exchange: string): string {
  return createHash('sha256').update(exchange).digest('hex');
}
