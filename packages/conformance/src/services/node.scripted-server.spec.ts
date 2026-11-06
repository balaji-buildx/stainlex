import { request as sendHttpRequest } from 'node:http';
import { performance } from 'node:perf_hooks';

import { createSourcePositionsModule } from '@stainlex/source-positions';
import { Socket } from 'node:net';

import { afterEach, describe, expect, it, vi } from 'vitest';

import { createConformanceModule } from '../conformance.module.js';
import { gapToleranceAboveMs } from '../constants/gap-tolerance.constant.js';
import { ScriptedAction } from '../enums/scripted-action.enum.js';
import type { IScriptedResponse } from '../interfaces/i-scripted-response.js';
import type { IScriptedRoute } from '../interfaces/i-scripted-route.js';
import type { IScriptedServerHandle } from '../interfaces/i-scripted-server-handle.js';
import type { IMonotonicClock } from '../ports/monotonic-clock.port.js';
import type { IScriptedServer } from '../ports/scripted-server.port.js';
import { NodeScriptedServer } from './node.scripted-server.js';

const { scriptedServer } = createConformanceModule(createSourcePositionsModule().yamlSourceService);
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

  it('resetSocket: the fetch rejects and resetAndDestroy was called', async () => {
    const resetSpy = vi.spyOn(Socket.prototype, 'resetAndDestroy');
    const handle = await startScripted([
      getRoute('/v1/reset', { action: ScriptedAction.resetSocket }),
    ]);

    await expect(fetch(`${handle.origin}/v1/reset`)).rejects.toThrow();

    expect(resetSpy).toHaveBeenCalledTimes(1);
  });

  it('refuse: the fetch rejects, and destroy was called but not resetAndDestroy', async () => {
    const resetSpy = vi.spyOn(Socket.prototype, 'resetAndDestroy');
    const destroySpy = vi.spyOn(Socket.prototype, 'destroy');
    const handle = await startScripted([getRoute('/v1/refuse', { action: ScriptedAction.refuse })]);

    await expect(fetch(`${handle.origin}/v1/refuse`)).rejects.toThrow();

    expect(destroySpy).toHaveBeenCalled();
    expect(resetSpy).not.toHaveBeenCalled();
  });

  it('stop twice resolves twice', async () => {
    const handle = await startScripted([]);

    await expect(handle.stop()).resolves.toBeUndefined();
    await expect(handle.stop()).resolves.toBeUndefined();
  });
});
