import {
  createConformanceModule,
  ScriptedAction,
  type IScriptedResponse,
  type IScriptedServerHandle,
} from '@stainlex/conformance';
import { createSourcePositionsModule } from '@stainlex/source-positions';
import { afterEach, describe, expect, it } from 'vitest';

import { MonitorFailureKind } from '../enums/monitor-failure-kind.enum.js';
import type { IMonitorHttpExchange } from '../interfaces/i-monitor-http-exchange.js';
import type { IMonitorHttpRequest } from '../interfaces/i-monitor-http-request.js';
import { FakeClock, FakeTimer } from '../test-support/fake-time.spec-support.js';
import { LoopbackOnlyHttpRequester } from '../test-support/loopback-only.spec-support.js';
import { NodeHttpRequester } from './node.http-requester.js';
import { NodeTimer } from './node.timer.js';

const { scriptedServer } = createConformanceModule(
  createSourcePositionsModule().yamlSourceService,
  { run: () => Promise.reject(new Error('this spec runs no driver')) },
);
const stops: Array<() => Promise<void>> = [];
const signal = new AbortController().signal;

afterEach(async () => {
  await Promise.all(stops.splice(0).map((stop) => stop()));
});

/**
 * Starts a scripted server with one `POST /x` answer.
 *
 * @param response - the scripted answer.
 * @returns its handle's origin and recorded-request reader.
 */
async function startServer(response: IScriptedResponse): Promise<IScriptedServerHandle> {
  const handle = await scriptedServer.start([
    { method: 'POST', path: '/x', responses: [response] },
  ]);
  stops.push(() => handle.stop());
  return handle;
}

/**
 * @param url - the target.
 * @param timeoutMs - the step timeout.
 * @returns a POST request with a form body.
 */
function formRequest(url: string, timeoutMs = 5000): IMonitorHttpRequest {
  return {
    method: 'POST',
    url,
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new TextEncoder().encode('a=1&b=two'),
    timeoutMs,
  };
}

describe('NodeHttpRequester, NodeTimer and the spec fakes (F48, task 913)', () => {
  it('times an exchange with the monotonic clock', async () => {
    const handle = await startServer({
      action: ScriptedAction.respond,
      status: 201,
      rawBody: 'ok',
    });
    const ticks = [100, 142.5];
    const requester = new NodeHttpRequester({ nowMs: (): number => ticks.shift() ?? 0 });
    const exchange = await requester.send(formRequest(`${handle.origin}/x`), signal);
    expect(exchange.status).toBe(201);
    expect(new TextDecoder().decode(exchange.body)).toBe('ok');
    expect(exchange.timeMs).toBe(42.5);
    expect(exchange.failure).toBeNull();
  });

  it('returns a timeout failure for a hung server', async () => {
    const handle = await startServer({ action: ScriptedAction.hang });
    const requester = new NodeHttpRequester(new FakeClock());
    const exchange = await requester.send(formRequest(`${handle.origin}/x`, 50), signal);
    expect(exchange.failure).toEqual({
      kind: MonitorFailureKind.timeout,
      reason: 'no response in 50 ms',
    });
  });

  it('returns a network failure for a refused connection', async () => {
    const handle = await startServer({ action: ScriptedAction.respond, status: 200 });
    await handle.stop();
    const requester = new NodeHttpRequester(new FakeClock());
    const exchange = await requester.send(formRequest(`${handle.origin}/x`), signal);
    expect(exchange.failure?.kind).toBe(MonitorFailureKind.network);
  });

  it('sends a form body as application/x-www-form-urlencoded', async () => {
    const handle = await startServer({ action: ScriptedAction.respond, status: 200 });
    await new NodeHttpRequester(new FakeClock()).send(formRequest(`${handle.origin}/x`), signal);
    const [recorded] = handle.listRecordedRequests();
    expect(recorded?.headers['content-type']).toBe('application/x-www-form-urlencoded');
    expect(recorded?.body).toBe('a=1&b=two');
  });

  it('wait resolves early on abort', async () => {
    const controller = new AbortController();
    const waiting = new NodeTimer().wait(60_000, controller.signal);
    controller.abort();
    await expect(waiting).resolves.toBeUndefined();
    await expect(new NodeTimer().wait(60_000, controller.signal)).resolves.toBeUndefined();
  });

  it('advances a FakeClock with a FakeTimer', async () => {
    const clock = new FakeClock(new Date('2026-12-11T00:00:00.000Z'));
    await new FakeTimer(clock).wait(1500, signal);
    expect([clock.nowMs(), clock.now().toISOString()]).toEqual([1500, '2026-12-11T00:00:01.500Z']);
  });

  it('refuses a non-loopback host in specs', async () => {
    const inner = {
      send: (): Promise<IMonitorHttpExchange> =>
        Promise.reject(new Error('inner must not be reached')),
    };
    const exchange = await new LoopbackOnlyHttpRequester(inner).send(
      formRequest('http://example.com/x'),
      signal,
    );
    expect(exchange.failure?.kind).toBe(MonitorFailureKind.network);
    expect(exchange.failure?.reason).toContain('example.com');
  });

  it('answers a .monitor.invalid host from its stub, never resolving it', async () => {
    const handle = await startServer({ action: ScriptedAction.respond, status: 202 });
    const port = Number(new URL(handle.origin).port);
    const requester = new LoopbackOnlyHttpRequester(
      new NodeHttpRequester(new FakeClock()),
      new Map([['api.monitor.invalid', port]]),
    );
    const exchange = await requester.send(formRequest('http://api.monitor.invalid/x'), signal);
    expect(exchange.status).toBe(202);
    expect(handle.listRecordedRequests()).toHaveLength(1);
  });

  it('returns a network failure for an unmapped .monitor.invalid host', async () => {
    const requester = new LoopbackOnlyHttpRequester(new NodeHttpRequester(new FakeClock()));
    const exchange = await requester.send(formRequest('http://nope.monitor.invalid/x'), signal);
    expect(exchange.failure).toEqual({
      kind: MonitorFailureKind.network,
      reason: 'no stub for nope.monitor.invalid',
    });
  });
});
