import { request as sendHttpRequest } from 'node:http';
import { connect, Socket } from 'node:net';
import { performance } from 'node:perf_hooks';

import { createSourcePositionsModule } from '@stainlex/source-positions';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { createConformanceModule } from '../conformance.module.js';
import {
  gapToleranceAboveMs,
  gapToleranceBelowMs,
  responseSettleTimeoutMs,
} from '../constants/gap-tolerance.constant.js';
import { ResponseEnd } from '../enums/response-end.enum.js';
import { ScriptedAction } from '../enums/scripted-action.enum.js';
import type { IRawConnectionOutcome } from '../interfaces/i-raw-connection-outcome.js';
import type { IScriptedResponse } from '../interfaces/i-scripted-response.js';
import type { IScriptedRoute } from '../interfaces/i-scripted-route.js';
import type { IScriptedServerHandle } from '../interfaces/i-scripted-server-handle.js';
import type { IMonotonicClock } from '../ports/monotonic-clock.port.js';
import type { IScriptedServer } from '../ports/scripted-server.port.js';
import { NodeScriptedServer } from './node.scripted-server.js';

const { scriptedServer } = createConformanceModule(
  createSourcePositionsModule().yamlSourceService,
  // This spec runs no driver; a scenario run would reject.
  { run: () => Promise.reject(new Error('this spec runs no driver')) },
);
const runningHandles: IScriptedServerHandle[] = [];

afterEach(async () => {
  vi.restoreAllMocks();
  await Promise.all(runningHandles.splice(0).map((handle) => handle.stop()));
});

/**
 * Starts a scripted server and registers its handle for `afterEach` to stop.
 *
 * @param routes - the scripted routes.
 * @param server - the server to start; the module's by default.
 * @returns the running handle.
 */
async function startScripted(
  routes: IScriptedRoute[],
  server: IScriptedServer = scriptedServer,
): Promise<IScriptedServerHandle> {
  const handle = await server.start(routes);
  runningHandles.push(handle);
  return handle;
}

/**
 * Builds a `GET` route.
 *
 * @param path - the route's pathname.
 * @param responses - its scripted answers, in order.
 * @returns the route.
 */
function getRoute(path: string, ...responses: IScriptedResponse[]): IScriptedRoute {
  return { method: 'GET', path, responses };
}

/**
 * Builds a `respond` action with a JSON body.
 *
 * @param status - the status code.
 * @returns the scripted response, with body `{}`.
 */
function respondWith(status: number): IScriptedResponse {
  return { action: ScriptedAction.respond, status, body: {} };
}

/**
 * Sends a request through `node:http`, which keeps repeated headers apart where `fetch` would merge
 * them.
 *
 * @param url - the full request URL.
 * @param headers - a flat name, value, name, value list, sent as written.
 * @param body - the request body.
 * @returns the response's status code, once its body has been read.
 */
function sendRawRequest(url: string, headers: string[], body: string): Promise<number> {
  return new Promise((resolve, reject) => {
    // A raw header list replaces Node's defaults, so it must carry the `host` the server requires.
    const rawHeaders = ['Host', new URL(url).host, ...headers];
    const outgoing = sendHttpRequest(url, { method: 'POST', headers: rawHeaders }, (response) => {
      response.resume();
      response.on('end', () => resolve(response.statusCode ?? 0));
    });
    outgoing.on('error', reject);
    outgoing.end(body);
  });
}

/**
 * Opens a raw TCP client, sends the given bytes, and reports how the connection ends.
 *
 * @param origin - the server's origin.
 * @param payload - the bytes to send, written as is.
 * @returns what the client received and how the connection ended.
 */
function sendRawBytes(origin: string, payload: string): Promise<IRawConnectionOutcome> {
  return new Promise((resolve) => {
    const { port } = new URL(origin);
    let received = '';
    let endedCleanly = false;
    const client = connect(Number(port), '127.0.0.1', () => client.write(payload));
    client.on('data', (chunk: Buffer) => {
      received += chunk.toString();
    });
    client.on('end', () => {
      endedCleanly = true;
    });
    client.on('error', () => undefined);
    client.on('close', () => resolve({ received, endedCleanly }));
  });
}

describe('NodeScriptedServer', () => {
  it('origin matches ^http://127\\.0\\.0\\.1:\\d+$', async () => {
    const handle = await startScripted([]);

    expect(handle.origin).toMatch(/^http:\/\/127\.0\.0\.1:\d+$/);
  });

  it('respond 200 {a: 1} answers application/json {"a":1}', async () => {
    const handle = await startScripted([
      getRoute('/v1/a', { action: ScriptedAction.respond, status: 200, body: { a: 1 } }),
    ]);

    const response = await fetch(`${handle.origin}/v1/a`);

    expect(response.status).toBe(200);
    expect(response.headers.get('content-type')).toBe('application/json');
    expect(await response.text()).toBe('{"a":1}');
  });

  it('rawBody is sent as is with the scripted headers', async () => {
    const handle = await startScripted([
      getRoute('/v1/raw', {
        action: ScriptedAction.respond,
        status: 201,
        headers: { 'Content-Type': 'text/plain', 'x-scripted': 'yes' },
        rawBody: '{not json',
      }),
    ]);

    const response = await fetch(`${handle.origin}/v1/raw`);

    expect(response.status).toBe(201);
    expect(response.headers.get('content-type')).toBe('text/plain');
    expect(response.headers.get('x-scripted')).toBe('yes');
    expect(await response.text()).toBe('{not json');
  });

  it('503, 503, 200 answer in order with connectionIndex 0, 1 and 2', async () => {
    const handle = await startScripted([
      getRoute('/v1/retry', respondWith(503), respondWith(503), respondWith(200)),
    ]);

    const statuses: number[] = [];
    for (let attempt = 0; attempt < 3; attempt += 1) {
      const response = await fetch(`${handle.origin}/v1/retry`);
      await response.text();
      statuses.push(response.status);
    }

    expect(statuses).toEqual([503, 503, 200]);
    expect(handle.listRecordedRequests().map((recorded) => recorded.connectionIndex)).toEqual([
      0, 1, 2,
    ]);
  });

  it('an unscripted path gets 599 and is recorded as unmatched', async () => {
    const handle = await startScripted([getRoute('/v1/a', respondWith(200))]);

    const response = await fetch(`${handle.origin}/v1/missing`);

    expect(response.status).toBe(599);
    expect(await response.text()).toBe('{"error":"unmatched"}');
    expect(handle.listRecordedRequests()).toMatchObject([
      { method: 'GET', path: '/v1/missing', isUnmatched: true },
    ]);
  });

  it('a fourth request to a three-response route gets 599', async () => {
    const handle = await startScripted([
      getRoute('/v1/a', respondWith(200), respondWith(200), respondWith(200)),
    ]);

    const statuses: number[] = [];
    for (let attempt = 0; attempt < 4; attempt += 1) {
      const response = await fetch(`${handle.origin}/v1/a`);
      await response.text();
      statuses.push(response.status);
    }

    expect(statuses).toEqual([200, 200, 200, 599]);
    expect(handle.listRecordedRequests().map((recorded) => recorded.isUnmatched)).toEqual([
      false,
      false,
      false,
      true,
    ]);
  });

  it('receivedAtMs comes from the injected clock', async () => {
    const stamps = [10, 20];
    const fakeClock: IMonotonicClock = { nowMs: () => stamps.shift() ?? -1 };
    const handle = await startScripted(
      [getRoute('/v1/a', respondWith(200), respondWith(200))],
      new NodeScriptedServer(fakeClock),
    );

    await (await fetch(`${handle.origin}/v1/a`)).text();
    await (await fetch(`${handle.origin}/v1/a`)).text();

    expect(handle.listRecordedRequests().map((recorded) => recorded.receivedAtMs)).toEqual([
      10, 20,
    ]);
  });

  it('delayHeaders 300 delays the response head at least 300 ms', async () => {
    const handle = await startScripted([
      getRoute('/v1/slow', { action: ScriptedAction.delayHeaders, status: 200, delayMs: 300 }),
    ]);

    const startedAtMs = performance.now();
    const response = await fetch(`${handle.origin}/v1/slow`);
    const elapsedMs = performance.now() - startedAtMs;
    await response.text();

    expect(response.status).toBe(200);
    expect(elapsedMs).toBeGreaterThanOrEqual(300);
    expect(elapsedMs).toBeLessThanOrEqual(300 + gapToleranceAboveMs);
  });

  it('a request is recorded with lower-cased headers, rawQuery a=1&a=2 and its body', async () => {
    const handle = await startScripted([
      { method: 'post', path: '/v1/items', responses: [respondWith(200)] },
    ]);

    const status = await sendRawRequest(
      `${handle.origin}/v1/items?a=1&a=2`,
      [
        'X-Custom',
        'Value',
        'Authorization',
        'first',
        'Authorization',
        'second',
        'Content-Length',
        '5',
      ],
      'hello',
    );

    expect(status).toBe(200);
    const [recorded] = handle.listRecordedRequests();
    expect(recorded).toMatchObject({
      method: 'POST',
      path: '/v1/items',
      rawQuery: 'a=1&a=2',
      body: 'hello',
      connectionIndex: 0,
      isUnmatched: false,
    });
    expect(recorded?.headers['x-custom']).toBe('Value');
    expect(recorded?.headers.authorization).toBe('first, second');
    expect(recorded?.headers).not.toHaveProperty('X-Custom');
  });

  it('hang: a fetch with AbortSignal.timeout(200) rejects with TimeoutError, and the request is recorded', async () => {
    const handle = await startScripted([getRoute('/v1/hang', { action: ScriptedAction.hang })]);

    const outcome = await fetch(`${handle.origin}/v1/hang`, {
      signal: AbortSignal.timeout(200),
    }).catch((error: Error) => error);

    expect(outcome).toMatchObject({ name: 'TimeoutError' });
    expect(handle.listRecordedRequests()).toMatchObject([{ path: '/v1/hang', isUnmatched: false }]);
  });

  it('stop resolves within 1000 ms with a hang socket open', async () => {
    const handle = await startScripted([getRoute('/v1/hang', { action: ScriptedAction.hang })]);
    void fetch(`${handle.origin}/v1/hang`).catch(() => undefined);
    await vi.waitFor(() => expect(handle.listRecordedRequests()).toHaveLength(1));

    const startedAtMs = performance.now();
    await handle.stop();

    expect(performance.now() - startedAtMs).toBeLessThan(1000);
  });

  it('resetSocket: the fetch rejects with ECONNRESET and resetAndDestroy was called', async () => {
    const resetSpy = vi.spyOn(Socket.prototype, 'resetAndDestroy');
    const handle = await startScripted([
      getRoute('/v1/reset', { action: ScriptedAction.resetSocket }),
    ]);

    const outcome = await fetch(`${handle.origin}/v1/reset`).catch((error: Error) => error);

    expect(outcome).toMatchObject({ cause: { code: 'ECONNRESET' } });
    expect(resetSpy).toHaveBeenCalledTimes(1);
  });

  it('refuse: the client sees a clean end with no bytes, and resetAndDestroy was not called', async () => {
    const resetSpy = vi.spyOn(Socket.prototype, 'resetAndDestroy');
    const handle = await startScripted([getRoute('/v1/refuse', { action: ScriptedAction.refuse })]);

    const outcome = await sendRawBytes(
      handle.origin,
      `GET /v1/refuse HTTP/1.1\r\nHost: ${new URL(handle.origin).host}\r\n\r\n`,
    );

    expect(outcome).toEqual({ received: '', endedCleanly: true });
    expect(resetSpy).not.toHaveBeenCalled();
    expect(handle.listRecordedRequests()).toMatchObject([{ path: '/v1/refuse' }]);
  });

  it('refuse: the fetch rejects with a closed-socket error', async () => {
    const handle = await startScripted([getRoute('/v1/refuse', { action: ScriptedAction.refuse })]);

    const outcome = await fetch(`${handle.origin}/v1/refuse`).catch((error: Error) => error);

    expect(outcome).toMatchObject({ cause: { code: 'UND_ERR_SOCKET' } });
  });

  it('stop resolves within 1000 ms with a delayHeaders 5000 timer pending', async () => {
    const handle = await startScripted([
      getRoute('/v1/slow', { action: ScriptedAction.delayHeaders, status: 200, delayMs: 5000 }),
    ]);
    void fetch(`${handle.origin}/v1/slow`).catch(() => undefined);
    await vi.waitFor(() => expect(handle.listRecordedRequests()).toHaveLength(1));

    const startedAtMs = performance.now();
    await handle.stop();

    expect(performance.now() - startedAtMs).toBeLessThan(1000);
  });

  it('stop resolves within 1000 ms with a connection held open mid-request', async () => {
    const handle = await startScripted([
      { method: 'POST', path: '/v1/partial', responses: [respondWith(200)] },
    ]);
    const midRequest = sendRawBytes(
      handle.origin,
      `POST /v1/partial HTTP/1.1\r\nHost: x\r\nContent-Length: 10\r\n\r\nhello`,
    );
    await vi.waitFor(() => expect(handle.listRecordedRequests()).toHaveLength(1));

    const startedAtMs = performance.now();
    await handle.stop();

    expect(performance.now() - startedAtMs).toBeLessThan(1000);
    await midRequest;
  });

  it('stop twice resolves twice', async () => {
    const handle = await startScripted([]);

    await expect(handle.stop()).resolves.toBeUndefined();
    await expect(handle.stop()).resolves.toBeUndefined();
  });

  it('concurrent requests take the queue in log order', async () => {
    const handle = await startScripted([getRoute('/v1/q', respondWith(201), respondWith(202))]);

    const statuses = await Promise.all(
      ['a', 'b'].map(async (name) => (await fetch(`${handle.origin}/v1/q?n=${name}`)).status),
    );

    const logged = handle.listRecordedRequests();
    const statusByQuery = new Map([
      ['n=a', statuses[0]],
      ['n=b', statuses[1]],
    ]);
    expect(logged.map((recorded) => statusByQuery.get(recorded.rawQuery))).toEqual([201, 202]);
  });

  it('a body response keeps a scripted content-type', async () => {
    const handle = await startScripted([
      getRoute('/v1/ct', {
        action: ScriptedAction.respond,
        status: 200,
        headers: { 'Content-Type': 'application/problem+json' },
        body: { a: 1 },
      }),
    ]);

    const response = await fetch(`${handle.origin}/v1/ct`);

    expect(response.headers.get('content-type')).toBe('application/problem+json');
    expect(await response.text()).toBe('{"a":1}');
  });

  it('every answer carries connection: close, even when a scripted Connection says otherwise', async () => {
    const handle = await startScripted([
      getRoute('/v1/conn', {
        action: ScriptedAction.respond,
        status: 200,
        headers: { Connection: 'keep-alive' },
      }),
    ]);

    const response = await fetch(`${handle.origin}/v1/conn`);
    await response.text();

    expect(response.headers.get('connection')).toBe('close');
  });

  it('a GET is recorded with an empty body and its host header', async () => {
    const handle = await startScripted([getRoute('/v1/a', respondWith(200))]);

    await (await fetch(`${handle.origin}/v1/a`)).text();

    const [recorded] = handle.listRecordedRequests();
    expect(recorded?.body).toBe('');
    expect(recorded?.headers.host).toBe(new URL(handle.origin).host);
    expect(recorded).toMatchObject({ responseEnd: null, chunksWritten: 0 });
  });
});

describe('NodeScriptedServer chunks', () => {
  it('chunks [a, b] with 50 ms answers both and records finished, 2', async () => {
    const handle = await startScripted([
      getRoute('/v1/stream', {
        action: ScriptedAction.chunks,
        status: 200,
        headers: { 'content-type': 'text/event-stream' },
        chunks: ['a', 'b'],
        chunkDelayMs: 50,
      }),
    ]);

    const response = await fetch(`${handle.origin}/v1/stream`);
    const reader: ReadableStreamDefaultReader<Uint8Array> | undefined = response.body?.getReader();
    const decoder = new TextDecoder();
    const received: string[] = [];
    const receivedAtMs: number[] = [];
    for (let read = await reader?.read(); read?.done === false; read = await reader?.read()) {
      received.push(decoder.decode(read.value));
      receivedAtMs.push(performance.now());
    }
    const gapMs = (receivedAtMs[1] ?? 0) - (receivedAtMs[0] ?? 0);

    expect(response.headers.get('content-type')).toBe('text/event-stream');
    expect(received).toEqual(['a', 'b']);
    expect(gapMs).toBeGreaterThanOrEqual(50 - gapToleranceBelowMs);
    expect(gapMs).toBeLessThanOrEqual(50 + gapToleranceAboveMs);
    await handle.settle(responseSettleTimeoutMs);
    expect(handle.listRecordedRequests()).toMatchObject([
      { responseEnd: ResponseEnd.finished, chunksWritten: 2 },
    ]);
  });

  it('a client abort after chunk 1 of 5 records closedByClient and chunksWritten < 5', async () => {
    const handle = await startScripted([
      getRoute('/v1/stream', {
        action: ScriptedAction.chunks,
        status: 200,
        chunks: ['1', '2', '3', '4', '5'],
        chunkDelayMs: 100,
      }),
    ]);
    const controller = new AbortController();

    const response = await fetch(`${handle.origin}/v1/stream`, { signal: controller.signal });
    const reader: ReadableStreamDefaultReader<Uint8Array> | undefined = response.body?.getReader();
    const first = await reader?.read();
    controller.abort();

    expect(new TextDecoder().decode(first?.value)).toBe('1');
    await handle.settle(responseSettleTimeoutMs);
    expect(handle.listRecordedRequests()[0]?.responseEnd).toBe(ResponseEnd.closedByClient);
    expect(handle.listRecordedRequests()[0]?.chunksWritten).toBeLessThan(5);
  });

  it('settle waits for a client that closes after settle began, then the log says closedByClient', async () => {
    const handle = await startScripted([
      getRoute('/v1/stream', {
        action: ScriptedAction.chunks,
        status: 200,
        chunks: ['1', '2', '3'],
        chunkDelayMs: 1000,
      }),
    ]);
    const controller = new AbortController();
    const response = await fetch(`${handle.origin}/v1/stream`, { signal: controller.signal });
    await response.body?.getReader().read();

    const settling = handle.settle(responseSettleTimeoutMs);
    controller.abort();

    await expect(settling).resolves.toBe(true);
    expect(handle.listRecordedRequests()[0]?.responseEnd).toBe(ResponseEnd.closedByClient);
  });

  it('settle resolves false at the timeout and leaves responseEnd null while a client holds the stream', async () => {
    const handle = await startScripted([
      getRoute('/v1/stream', {
        action: ScriptedAction.chunks,
        status: 200,
        chunks: ['1', '2'],
        chunkDelayMs: 5000,
      }),
    ]);
    const response = await fetch(`${handle.origin}/v1/stream`);
    await response.body?.getReader().read();

    await expect(handle.settle(50)).resolves.toBe(false);
    expect(handle.listRecordedRequests()[0]?.responseEnd).toBeNull();
  });

  it('settle resolves true at once when no chunks response is open', async () => {
    const handle = await startScripted([getRoute('/v1/a', respondWith(200))]);
    await (await fetch(`${handle.origin}/v1/a`)).text();

    await expect(handle.settle(responseSettleTimeoutMs)).resolves.toBe(true);
  });
});
