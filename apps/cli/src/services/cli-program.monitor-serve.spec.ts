import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { createStainlexCore, type IStainlexCore } from '@stainlex/core';
import {
  AjvCompilingValidatorSource,
  JsonFileMonitorStateStore,
  FileRunReportStore,
  NodeHttpRequester,
} from '@stainlex/monitor';
import {
  createScriptedServer,
  FakeClock,
  FakeTimer,
  type IScriptedServerHandle,
  LoopbackOnlyHttpRequester,
  ScriptedAction,
} from '@stainlex/monitor/test-support';
import { createGcsClient, FakeGcsServer } from '@stainlex/monitor-runners/test-support';
import {
  GcsMonitorStateStore,
  GcsRunReportStore,
  RoutingMonitorStateStore,
  RoutingRunReportStore,
} from '@stainlex/monitor-runners';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { CliProgramService } from './cli-program.service.js';
import { CapturingReporter, FakeHostProcess } from './cli-program.spec-support.js';
import { ExitCodeService } from './exit-code.service.js';

const now = new Date('2026-12-12T10:00:00.000Z');
const directories: string[] = [];
const stops: Array<() => Promise<void>> = [];

afterEach(async () => {
  vi.unstubAllEnvs();
  await Promise.all(stops.splice(0).map((stop) => stop()));
  for (const directory of directories.splice(0)) {
    rmSync(directory, { recursive: true, force: true });
  }
});

/** Picks a port nothing listens on: bind port 0, read it, release it. */
async function pickFreePort(): Promise<number> {
  const probe = createServer();
  await new Promise<void>((resolve) => {
    probe.listen(0, '127.0.0.1', resolve);
  });
  const address = probe.address();
  await new Promise<void>((resolve) => {
    probe.close(() => resolve());
  });
  return typeof address === 'object' && address !== null ? address.port : 0;
}

/** Starts the Cloud Storage fake and the real core, whose stores route `gs://` paths to it. */
async function startCore(): Promise<{ core: IStainlexCore; gcs: FakeGcsServer }> {
  const gcs = new FakeGcsServer();
  const origin = await gcs.start();
  stops.push(() => gcs.stop());
  const client = createGcsClient(origin);
  const validators = new AjvCompilingValidatorSource();
  const clock = new FakeClock(now);
  const core = createStainlexCore({
    clock,
    random: { nextFloat: () => 0.5 },
    monitorPartOverrides: {
      clock,
      monotonicClock: new FakeClock(),
      timer: new FakeTimer(clock),
      httpRequester: new LoopbackOnlyHttpRequester(new NodeHttpRequester(new FakeClock())),
      generatorVersion: '0.0.0',
      stateStore: new RoutingMonitorStateStore(
        new GcsMonitorStateStore(client, validators),
        new JsonFileMonitorStateStore(validators),
      ),
      reportStore: new RoutingRunReportStore(
        new GcsRunReportStore(client),
        new FileRunReportStore(),
      ),
    },
  });
  return { core, gcs };
}

/** Writes a check that GETs `url` (a full URL or a path of the environment's base URL), and `extra` files. */
function writeChecks(url: string, extra: Readonly<Record<string, string>> = {}): string {
  const root = mkdtempSync(join(tmpdir(), 'stainlex-monitor-serve-'));
  directories.push(root);
  const directory = join(root, 'monitors');
  mkdirSync(directory);
  const target = url.startsWith('/') ? `path: ${url}` : `url: ${url}`;
  writeFileSync(
    join(directory, 'one.monitor.yml'),
    [
      'name: one',
      'schedule: { every: 1h }',
      'steps:',
      '  - request:',
      '      method: GET',
      `      ${target}`,
      '    assert:',
      '      - source: status',
      '        is: equals',
      '        value: 200',
      '',
    ].join('\n'),
  );
  for (const [name, text] of Object.entries(extra)) {
    writeFileSync(join(directory, name), text);
  }
  return directory;
}

/** Starts a target that answers `/ok` with 200 and `/hang` never. */
async function startTarget(): Promise<IScriptedServerHandle> {
  const handle = await createScriptedServer().start([
    {
      method: 'GET',
      path: '/ok',
      responses: Array.from({ length: 5 }, () => ({
        action: ScriptedAction.respond,
        status: 200,
        body: {},
      })),
    },
    { method: 'GET', path: '/hang', responses: [{ action: ScriptedAction.hang }] },
  ]);
  stops.push(() => handle.stop());
  return handle;
}

/** Starts `monitor serve` against the real core, returning its origin and the outcome of the command. */
async function startServe(
  core: IStainlexCore,
  directory: string,
  hostProcess: FakeHostProcess,
  extra: readonly string[] = [],
): Promise<{ origin: string; exitCode: Promise<number> }> {
  const port = await pickFreePort();
  const exitCode = new CliProgramService(
    () => core,
    new CapturingReporter(),
    new ExitCodeService(),
    hostProcess,
  ).run(
    [
      'node',
      'stainlex',
      'monitor',
      'serve',
      '--port',
      String(port),
      '--dir',
      directory,
      '--state',
      'gs://bucket/state.json',
      '--report-prefix',
      'gs://bucket/reports',
      ...extra,
    ],
    process.cwd(),
  );
  const origin = `http://127.0.0.1:${port}`;
  await vi.waitFor(async () => {
    expect((await fetch(`${origin}/nothing`)).status).toBe(404);
  });
  return { origin, exitCode };
}

describe('stainlex monitor serve (F48, M16 task 1041)', () => {
  it('runs once per POST /run and answers the totals', async () => {
    const target = await startTarget();
    const { core, gcs } = await startCore();
    const hostProcess = new FakeHostProcess();
    const { origin, exitCode } = await startServe(
      core,
      writeChecks(`${target.origin}/ok`),
      hostProcess,
    );
    const response = await fetch(`${origin}/run`, { method: 'POST' });
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      checks: 1,
      failed: 0,
      messagesSent: 0,
      isLeaseHeld: false,
    });
    expect(target.listRecordedRequests()).toHaveLength(1);
    expect(gcs.textOf('bucket', 'state.json')).toContain('"one"');
    expect(gcs.namesUnder('bucket', 'reports/')).toHaveLength(1);
    hostProcess.emit('SIGTERM');
    await exitCode;
  });

  it('runs every check in the environment the deploy names', async () => {
    const local = await startTarget();
    const staging = await startTarget();
    const { core } = await startCore();
    vi.stubEnv('MONITOR_ENVIRONMENT', 'staging');
    const environments = [
      'environments:',
      `  local: { baseUrl: ${local.origin} }`,
      `  staging: { baseUrl: ${staging.origin} }`,
      '',
    ].join('\n');
    const hostProcess = new FakeHostProcess();
    const directory = writeChecks('/ok', { 'environments.yml': environments });
    const { origin, exitCode } = await startServe(core, directory, hostProcess);
    await fetch(`${origin}/run`, { method: 'POST' });
    expect(staging.listRecordedRequests()).toHaveLength(1);
    expect(local.listRecordedRequests()).toHaveLength(0);
    hostProcess.emit('SIGTERM');
    await exitCode;
  });

  it('abandons the run on SIGTERM and writes nothing', async () => {
    const target = await startTarget();
    const { core, gcs } = await startCore();
    const hostProcess = new FakeHostProcess();
    const { origin, exitCode } = await startServe(
      core,
      writeChecks(`${target.origin}/hang`),
      hostProcess,
    );
    const run = fetch(`${origin}/run`, { method: 'POST' }).catch(() => null);
    await vi.waitFor(() => expect(target.listRecordedRequests()).toHaveLength(1));
    hostProcess.emit('SIGTERM');
    await run;
    await exitCode;
    expect(gcs.textOf('bucket', 'state.json')).toBeUndefined();
    expect(gcs.namesUnder('bucket', 'reports/')).toEqual([]);
    expect(gcs.requests.filter(({ method }) => method === 'POST' || method === 'PUT')).toEqual([]);
  });
});
