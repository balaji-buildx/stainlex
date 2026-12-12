import { mkdirSync, mkdtempSync, readFileSync, rmSync, existsSync, writeFileSync } from 'node:fs';
import { createServer, type Server } from 'node:http';
import { arch, cpus, platform, tmpdir } from 'node:os';
import { join } from 'node:path';
import { cpuUsage, version } from 'node:process';
import { fileURLToPath } from 'node:url';

import {
  AjvCompilingValidatorSource,
  MonitorCheckStatus,
  parseMonitorStateText,
  type ISlackWebhookBody,
} from '@stainlex/monitor';
import { runnerEnvironmentVariables } from '@stainlex/monitor-runners';
import {
  InMemoryD1Database,
  InMemoryR2Bucket,
  type IMonitorWorkerEnv,
  type IWorkersScheduledModule,
} from '@stainlex/monitor-runners/test-support';
import {
  createScriptedServer,
  ScriptedAction,
  SecretSentinelScanner,
  type IScriptedServerHandle,
} from '@stainlex/monitor/test-support';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

import type { ICapturedConsole } from '../interfaces/i-captured-console.js';
import type { IFakeWorkerEnv } from '../interfaces/i-fake-worker-env.js';
import type { IGatedTarget } from '../interfaces/i-gated-target.js';
import { buildScratchRuntimes, copyFilledFixture } from './aws-lambda-acceptance.spec-support.js';
import {
  buildWorkersAcceptanceBundle,
  importBundledWorker,
} from './cloudflare-workers-acceptance.spec-support.js';

/** The check fixtures the AWS acceptance uses: a Slack-posting `status` check and a scripted one. */
const fixtures = fileURLToPath(
  new URL('../../../../test/fixtures/monitor-runners/aws-lambda/', import.meta.url),
);

const { stateDatabase, reportBucket, reportBucketName, environment } = runnerEnvironmentVariables;
const reportBucketLabel = 'acceptance-reports';
const firstRunAt = new Date('2026-12-12T10:00:00.000Z');
const aMinuteMs = 60_000;
const cronTrigger = { cron: '* * * * *', type: 'scheduled', scheduledTime: 0 };
const checksInCpuRun = 100;
const scratchRoot = mkdtempSync(join(tmpdir(), 'stainlex-m16-workers-acceptance-'));
const stops: Array<() => Promise<void>> = [];
const sentinels = new SecretSentinelScanner(2);

let runtimeDirectory = '';

/** Starts a scripted `/ok` target whose answers are `statuses`, in order. */
async function startTarget(statuses: readonly number[]): Promise<IScriptedServerHandle> {
  const handle = await createScriptedServer().start([
    {
      method: 'GET',
      path: '/ok',
      responses: statuses.map((status) => ({ action: ScriptedAction.respond, status, body: {} })),
    },
  ]);
  stops.push(() => handle.stop());
  return handle;
}

/** Starts a scripted Slack that accepts `count` posts to `/hook`. */
async function startSlack(count: number): Promise<IScriptedServerHandle> {
  const handle = await createScriptedServer().start([
    {
      method: 'POST',
      path: '/hook',
      responses: Array.from({ length: count }, () => ({
        action: ScriptedAction.respond,
        status: 200,
        rawBody: 'ok',
      })),
    },
  ]);
  stops.push(() => handle.stop());
  return handle;
}

/** Starts the gated target on a loopback port. */
async function startGatedTarget(): Promise<IGatedTarget> {
  let hitCount = 0;
  let release: () => void = () => undefined;
  let markArrived: () => void = () => undefined;
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  const arrived = new Promise<void>((resolve) => {
    markArrived = resolve;
  });
  const server = createServer((request, response) => {
    request.resume();
    hitCount += 1;
    markArrived();
    void gate.then(() => response.writeHead(200, { 'Content-Type': 'application/json' }).end('{}'));
  });
  await listen(server);
  stops.push(() => closeServer(server, release));
  return { origin: originOf(server), arrived, hits: () => hitCount, release };
}

/** Starts a loopback target that answers every request `200 {}` at once. */
async function startQuickTarget(): Promise<string> {
  const server = createServer((request, response) => {
    request.resume();
    response.writeHead(200, { 'Content-Type': 'application/json' }).end('{}');
  });
  await listen(server);
  stops.push(() => closeServer(server, () => undefined));
  return originOf(server);
}

/** Starts a server listening on a free loopback port. */
function listen(server: Server): Promise<void> {
  return new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
}

/** Reads a listening server's loopback origin. */
function originOf(server: Server): string {
  const address = server.address();
  return `http://127.0.0.1:${typeof address === 'object' && address !== null ? address.port : 0}`;
}

/** Releases any held answer, drops open connections and stops a server. */
async function closeServer(server: Server, release: () => void): Promise<void> {
  release();
  server.closeAllConnections();
  await new Promise<void>((resolve) => server.close(() => resolve()));
}

/** Builds a fake `env` over fresh in-memory bindings, with `variables` beside them. */
function createFakeEnv(variables: Readonly<Record<string, string>>): IFakeWorkerEnv {
  const database = new InMemoryD1Database();
  const bucket = new InMemoryR2Bucket();
  return {
    env: { [stateDatabase]: database, [reportBucket]: bucket, ...variables },
    database,
    bucket,
  };
}

/** Calls `scheduled()` with the fake context and resolves once every promise handed to `waitUntil` has settled. */
async function trigger(worker: IWorkersScheduledModule, env: IMonitorWorkerEnv): Promise<void> {
  const waited: Array<Promise<void>> = [];
  worker.scheduled(cronTrigger, env, {
    waitUntil: (promise) => waited.push(promise.then(() => undefined)),
  });
  await Promise.all(waited);
}

/** Copies a fixture into scratch with its origins filled and bundles it for Workers. */
async function bundleFixture(
  fixture: string,
  origins: Readonly<Record<string, string>>,
  name: string,
): ReturnType<typeof buildWorkersAcceptanceBundle> {
  const checkDirectory = join(scratchRoot, `${name}-checks`);
  copyFilledFixture(join(fixtures, fixture), checkDirectory, origins);
  return buildWorkersAcceptanceBundle({ scratchRoot, runtimeDirectory, checkDirectory, name });
}

/** Reads the Slack bodies a scripted Slack recorded, in order. */
function readSlackBodies(slack: IScriptedServerHandle): ISlackWebhookBody[] {
  return slack
    .listRecordedRequests()
    .map(({ body }): ISlackWebhookBody => JSON.parse(body) as ISlackWebhookBody);
}

/** Captures what the Worker prints, whatever the console method. */
function captureConsole(): ICapturedConsole {
  const spies = (['log', 'info', 'warn', 'error', 'debug'] as const).map((method) =>
    vi.spyOn(console, method).mockImplementation(() => undefined),
  );
  const [, , , errorSpy] = spies;
  const printed = (spy: (typeof spies)[number]): string[] =>
    spy.mock.calls.map((call) => call.map(String).join(' '));
  return {
    lines: () => spies.flatMap(printed),
    errors: () => (errorSpy === undefined ? [] : printed(errorSpy)),
  };
}

beforeAll(async () => {
  runtimeDirectory = await buildScratchRuntimes(scratchRoot);
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

afterAll(async () => {
  await Promise.all(stops.splice(0).map((stop) => stop()));
  rmSync(scratchRoot, { recursive: true, force: true });
});

describe('the Cloudflare Workers runner, end to end (F48, M16 task 1033)', () => {
  it('m16-workers-acceptance-1', async () => {
    const primary = await startTarget([200]);
    const secondary = await startTarget([500, 200]);
    const slack = await startSlack(2);
    const webhook = `${slack.origin}/hook`;
    const bundle = await bundleFixture(
      'status',
      { PRIMARY_ORIGIN: primary.origin, SECONDARY_ORIGIN: secondary.origin },
      'status-bundle-1',
    );
    const { env, database, bucket } = createFakeEnv({
      SLACK_HOOK: webhook,
      API_TOKEN: sentinels.values[0] ?? '',
      [environment]: 'secondary',
      [reportBucketName]: reportBucketLabel,
    });
    const worker = await importBundledWorker(bundle.directory);
    const output = captureConsole();
    vi.useFakeTimers({ toFake: ['Date'] });

    vi.setSystemTime(firstRunAt);
    await trigger(worker, env);
    vi.setSystemTime(new Date(firstRunAt.getTime() + aMinuteMs));
    await trigger(worker, env);

    expect(bundle.outcome.isFailing).toBe(false);
    expect(secondary.listRecordedRequests()).toHaveLength(2);
    expect(primary.listRecordedRequests()).toHaveLength(0);
    const [failureCard, recoveredCard] = readSlackBodies(slack);
    expect(failureCard?.attachments[0]?.title).toContain('status');
    expect(recoveredCard?.attachments[0]?.title).toContain('status');
    expect(recoveredCard?.attachments[0]?.text).not.toBe(failureCard?.attachments[0]?.text);
    expect(JSON.stringify(failureCard)).toContain(
      `r2://${reportBucketLabel}/reports/2026-12-12T10-00-00.000Z.html`,
    );
    expect([...bucket.objects.keys()].sort()).toEqual([
      'reports/2026-12-12T10-00-00.000Z.html',
      'reports/2026-12-12T10-01-00.000Z.html',
    ]);
    const stored = parseMonitorStateText(
      database.document ?? '',
      new AjvCompilingValidatorSource().state(),
    );
    expect(stored.problem).toBeNull();
    expect(stored.state.checks).toEqual([
      expect.objectContaining({
        name: 'status',
        lastStatus: MonitorCheckStatus.passed,
        lastRunAt: '2026-12-12T10:01:00.000Z',
        consecutiveFailures: 0,
        failingSince: null,
      }),
    ]);
    expect(database.leaseExpiresAt).toBe(0);
    expect(database.rowsWritten).toBe(2 * (1 + 1 + 1));
    const exposed = [database.document ?? '', ...bucket.objects.values(), ...output.lines()];
    expect(
      sentinels.scanTexts([...exposed, ...slack.listRecordedRequests().map((r) => r.body)]),
    ).toEqual([]);
    expect(exposed.filter((text) => text.includes(webhook))).toEqual([]);
    expect(output.errors()).toEqual([]);
  });

  it('m16-workers-acceptance-2', async () => {
    const target = await startGatedTarget();
    const slack = await startSlack(1);
    const webhook = `${slack.origin}/hook`;
    const bundle = await bundleFixture(
      'status',
      { PRIMARY_ORIGIN: target.origin, SECONDARY_ORIGIN: target.origin },
      'status-bundle-2',
    );
    const { env, database, bucket } = createFakeEnv({
      SLACK_HOOK: webhook,
      API_TOKEN: sentinels.values[0] ?? '',
    });
    const worker = await importBundledWorker(bundle.directory);
    const output = captureConsole();

    const firstRun = trigger(worker, env);
    await target.arrived;
    const rowsWhileHeld = database.rowsWritten;
    await trigger(worker, env);

    expect(output.errors()).toEqual(['Monitor/RunLeaseHeld']);
    expect(target.hits()).toBe(1);
    expect(slack.listRecordedRequests()).toHaveLength(0);
    expect(database.document).toBeNull();
    expect(bucket.objects.size).toBe(0);
    expect(database.rowsWritten).toBe(rowsWhileHeld);
    target.release();
    await firstRun;
    expect(target.hits()).toBe(1);
    expect(database.document).toContain('"status"');
    expect(slack.listRecordedRequests()).toHaveLength(0);
    expect(bucket.objects.size).toBe(1);
    const exposed = [database.document ?? '', ...bucket.objects.values(), ...output.lines()];
    expect(sentinels.scanTexts(exposed)).toEqual([]);
    expect(exposed.filter((text) => text.includes(webhook))).toEqual([]);
  });

  it('m16-workers-acceptance-3', async () => {
    const bundle = await bundleFixture(
      'status',
      { PRIMARY_ORIGIN: 'http://127.0.0.1:9', SECONDARY_ORIGIN: 'http://127.0.0.1:9' },
      'status-bundle-3',
    );

    const texts = ['index.mjs', 'monitor-data.mjs'].map((file) =>
      readFileSync(join(bundle.directory, file), 'utf8'),
    );

    expect(texts.every((text) => text.length > 0)).toBe(true);
    for (const text of texts) {
      expect(text).not.toMatch(/\bfrom\s*["']node:/);
      expect(text).not.toMatch(/\bimport\(\s*["']node:/);
      expect(text).not.toMatch(/\brequire\(\s*["']node:/);
      expect(text).not.toMatch(/(?<![.\w])eval\(/);
      expect(text).not.toMatch(/\bnew\s+Function\b/);
    }
  });

  it('m16-workers-acceptance-4', async () => {
    const bundle = await bundleFixture(
      'scripted',
      { PRIMARY_ORIGIN: 'http://127.0.0.1:9', SECONDARY_ORIGIN: 'http://127.0.0.1:9' },
      'scripted-bundle-4',
    );

    expect(bundle.outcome.isFailing).toBe(true);
    expect(bundle.outcome.diagnostics.map(({ code }) => code)).toEqual([
      'Monitor/BundleScriptUnsupported',
    ]);
    expect(bundle.outcome.writtenPaths).toEqual([]);
    expect(existsSync(bundle.directory)).toBe(false);
  });

  it("measures the run's CPU time in Node for 100 fixture checks", async ({ annotate }) => {
    const origin = await startQuickTarget();
    const checkDirectory = join(scratchRoot, 'cpu-checks');
    mkdirSync(checkDirectory, { recursive: true });
    writeFileSync(
      join(checkDirectory, 'environments.yml'),
      `environments:\n  primary:\n    baseUrl: ${origin}\n`,
    );
    for (let index = 1; index <= checksInCpuRun; index += 1) {
      const name = `check-${String(index).padStart(3, '0')}`;
      writeFileSync(
        join(checkDirectory, `${name}.monitor.yml`),
        `name: ${name}\nschedule: { every: 1m }\nenvironment: primary\nsteps:\n  - request:\n      method: GET\n      path: /ok\n    assert:\n      - { source: status, is: equals, value: 200 }\n`,
      );
    }
    const bundle = await buildWorkersAcceptanceBundle({
      scratchRoot,
      runtimeDirectory,
      checkDirectory,
      name: 'cpu-bundle',
    });
    const { env, database } = createFakeEnv({});
    const worker = await importBundledWorker(bundle.directory);

    const cpuBefore = cpuUsage();
    const wallBefore = Date.now();
    await trigger(worker, env);
    const { user, system } = cpuUsage(cpuBefore);
    const wallMs = Date.now() - wallBefore;

    const cpuMs = (user + system) / 1000;
    // Node CPU time of the whole run, the loopback target in this process included; never a Workers limit (G12).
    await annotate(
      `m16 workers cpu: ${cpuMs.toFixed(1)} ms CPU (user ${(user / 1000).toFixed(1)}, system ${(system / 1000).toFixed(1)}) for ${checksInCpuRun} checks, wall ${wallMs} ms; ${version} ${platform()} ${arch()} ${cpus()[0]?.model ?? ''}`,
    );
    const stored = parseMonitorStateText(
      database.document ?? '',
      new AjvCompilingValidatorSource().state(),
    );
    expect(stored.state.checks).toHaveLength(checksInCpuRun);
  });
});
