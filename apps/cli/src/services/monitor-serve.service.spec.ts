import type { IMonitorRunOnceRequest, IMonitorRunReport } from '@stainlex/monitor';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { MonitorServeService } from './monitor-serve.service.js';

const request: IMonitorRunOnceRequest = {
  checkDirectory: 'monitors',
  statePath: 'gs://bucket/state.json',
  reportDirectory: null,
  environment: {},
  runnerLabel: 'Google Cloud Run',
  environmentName: null,
  label: null,
  buildSource: {
    startDirectory: '.',
    configOverride: null,
    specOverrides: [],
    isVerbose: false,
    allowRemoteRefs: false,
  },
};

/** A report with no checks, which the totals fold to zeros. */
const emptyReport: IMonitorRunReport = {
  schemaVersion: 1,
  label: 'Stainlex monitor',
  startedAt: '2026-12-12T10:00:00.000Z',
  finishedAt: '2026-12-12T10:00:00.000Z',
  isFailing: false,
  checks: [],
  notifications: [],
  diagnostics: [],
};

const controllers: AbortController[] = [];
const servers: Array<Promise<void>> = [];

afterEach(async () => {
  for (const controller of controllers.splice(0)) {
    controller.abort();
  }
  await Promise.all(servers.splice(0));
});

/** Starts the service on a free port and answers it. */
async function startServing(
  runOnce: (signal: AbortSignal) => Promise<IMonitorRunReport>,
): Promise<string> {
  const controller = new AbortController();
  controllers.push(controller);
  const service = new MonitorServeService(
    { runOnce: (_request, signal): Promise<IMonitorRunReport> => runOnce(signal) },
    request,
  );
  const listening = new Promise<number>((resolve) => {
    servers.push(service.serve(0, controller.signal, resolve));
  });
  return `http://127.0.0.1:${await listening}`;
}

describe('MonitorServeService (F48, M16 task 1041)', () => {
  it('answers 429 while a run is in flight', async () => {
    let finish: (report: IMonitorRunReport) => void = () => undefined;
    const runOnce = vi.fn(
      () =>
        new Promise<IMonitorRunReport>((resolve) => {
          finish = resolve;
        }),
    );
    const origin = await startServing(runOnce);
    const first = fetch(`${origin}/run`, { method: 'POST' });
    await vi.waitFor(() => expect(runOnce).toHaveBeenCalledTimes(1));
    const second = await fetch(`${origin}/run`, { method: 'POST' });
    expect(second.status).toBe(429);
    expect(runOnce).toHaveBeenCalledTimes(1);
    finish(emptyReport);
    expect((await first).status).toBe(200);
    const third = fetch(`${origin}/run`, { method: 'POST' });
    await vi.waitFor(() => expect(runOnce).toHaveBeenCalledTimes(2));
    finish(emptyReport);
    expect((await third).status).toBe(200);
  });

  it('answers 404 to any other path', async () => {
    const runOnce = vi.fn(() => Promise.resolve(emptyReport));
    const origin = await startServing(runOnce);
    const statuses = await Promise.all([
      fetch(`${origin}/run`).then(({ status }) => status),
      fetch(`${origin}/`, { method: 'POST' }).then(({ status }) => status),
      fetch(`${origin}/run/extra`, { method: 'POST' }).then(({ status }) => status),
      fetch(`${origin}/healthz`).then(({ status }) => status),
    ]);
    expect(statuses).toEqual([404, 404, 404, 404]);
    expect(runOnce).not.toHaveBeenCalled();
  });

  it('answers 500 without the error text when the run fails, and runs again after', async () => {
    const runOnce = vi
      .fn<(signal: AbortSignal) => Promise<IMonitorRunReport>>()
      .mockRejectedValueOnce(new Error('token=secret-value'))
      .mockResolvedValue(emptyReport);
    const origin = await startServing(runOnce);
    const failed = await fetch(`${origin}/run`, { method: 'POST' });
    expect(failed.status).toBe(500);
    expect(await failed.text()).not.toContain('secret-value');
    expect((await fetch(`${origin}/run`, { method: 'POST' })).status).toBe(200);
  });
});
