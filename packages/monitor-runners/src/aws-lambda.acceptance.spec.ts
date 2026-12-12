import { mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

import { createStainlexCore } from '@stainlex/core';
import {
  GlobalMonotonicClock,
  MonitorRunnerTarget,
  NodeHttpRequester,
  type IMonitorDataModule,
  type IMonitorWriteOutcome,
  type IRunOnceSummary,
  type ISlackWebhookBody,
} from '@stainlex/monitor';
import {
  createScriptedServer,
  LoopbackOnlyHttpRequester,
  ScriptedAction,
  SecretSentinelScanner,
  type IScriptedServerHandle,
} from '@stainlex/monitor/test-support';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

import { runnerEnvironmentVariables } from './constants/runner-environment.constant.js';
import { createLambdaHandler } from './services/aws-lambda.handler-factory.js';
import {
  buildLambdaAcceptanceBundle,
  buildScratchRuntimes,
} from './services/aws-lambda-acceptance.spec-support.js';
import { InMemoryS3ObjectClient } from './services/in-memory-s3.spec-support.js';
import { NodeChildProcessRunner } from './services/node-child.process-runner.js';
import { ProcessRunnerEnvironment } from './services/process.runner-environment.js';

/** The check fixture: one check on a 1-minute schedule, with an environments file of two named environments. */
const statusChecks = fileURLToPath(
  new URL('../../../test/fixtures/monitor-runners/aws-lambda/status/', import.meta.url),
);

const bucket = 'acceptance-bucket';
const firstRunAt = new Date('2026-12-12T10:00:00.000Z');
const aMinuteMs = 60_000;
const scratchRoot = mkdtempSync(join(tmpdir(), 'stainlex-m16-aws-acceptance-'));
const stops: Array<() => Promise<void>> = [];
const sentinels = new SecretSentinelScanner(2);
const environment = new ProcessRunnerEnvironment();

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

/**
 * Sets the function's variables for one test; `afterEach` restores them.
 *
 * @param variables - the variables the Lambda would have, besides the bucket.
 */
function stubFunctionEnvironment(variables: Readonly<Record<string, string>>): void {
  vi.stubEnv(runnerEnvironmentVariables.bucket, bucket);
  for (const [name, value] of Object.entries(variables)) {
    vi.stubEnv(name, value);
  }
}

/**
 * Builds the handler over the bundle's data module, the in-memory S3 and loopback-only HTTP.
 *
 * @param s3Client - the in-memory bucket.
 * @param data - the bundle's data module.
 * @returns the handler.
 */
function createAcceptanceHandler(
  s3Client: InMemoryS3ObjectClient,
  data: IMonitorDataModule,
): () => Promise<IRunOnceSummary> {
  return createLambdaHandler(data, environment, {
    s3Client,
    httpRequester: new LoopbackOnlyHttpRequester(new NodeHttpRequester(new GlobalMonotonicClock())),
    processRunner: new NodeChildProcessRunner(environment),
  });
}

/**
 * Writes `template.yaml` with `monitor init --target aws-lambda`, whose writer is rooted at the working directory, so
 * the working directory is the scratch directory for the call.
 *
 * @param directory - the scratch directory; the file goes to `<directory>/deploy/template.yaml`.
 * @returns what `init` answered.
 */
function writeDeployTemplate(directory: string): IMonitorWriteOutcome {
  const workingDirectory = process.cwd();
  process.chdir(directory);
  try {
    return createStainlexCore({
      clock: { now: () => new Date() },
      random: { nextFloat: () => Math.random() },
    }).monitor.init({
      ci: MonitorRunnerTarget.awsLambda,
      checkDirectory: statusChecks,
      outputPath: 'deploy',
    });
  } finally {
    process.chdir(workingDirectory);
  }
}

/** Reads the Slack bodies a scripted Slack recorded, in order. */
function readSlackBodies(slack: IScriptedServerHandle): ISlackWebhookBody[] {
  return slack
    .listRecordedRequests()
    .map(({ body }): ISlackWebhookBody => JSON.parse(body) as ISlackWebhookBody);
}

beforeAll(async () => {
  runtimeDirectory = await buildScratchRuntimes(scratchRoot);
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.useRealTimers();
});

afterAll(async () => {
  await Promise.all(stops.splice(0).map((stop) => stop()));
  rmSync(scratchRoot, { recursive: true, force: true });
});

describe('the AWS Lambda runner, end to end (F48, M16 task 1023)', () => {
  it('m16-aws-acceptance-1', async () => {
    const primary = await startTarget([200]);
    const secondary = await startTarget([500, 200]);
    const slack = await startSlack(2);
    const bundle = await buildLambdaAcceptanceBundle({
      scratchRoot,
      runtimeDirectory,
      fixtureDirectory: statusChecks,
      origins: { PRIMARY_ORIGIN: primary.origin, SECONDARY_ORIGIN: secondary.origin },
      name: 'status-bundle-1',
      deno: null,
    });
    stubFunctionEnvironment({
      SLACK_HOOK: `${slack.origin}/hook`,
      API_TOKEN: sentinels.values[0] ?? '',
      [runnerEnvironmentVariables.environment]: 'secondary',
    });
    const s3Client = new InMemoryS3ObjectClient();
    const handler = createAcceptanceHandler(s3Client, bundle.data);
    vi.useFakeTimers({ toFake: ['Date'] });

    vi.setSystemTime(firstRunAt);
    const failing = await handler();
    vi.setSystemTime(new Date(firstRunAt.getTime() + aMinuteMs));
    const passing = await handler();

    expect(failing).toEqual({ checks: 1, failed: 1, messagesSent: 1, isLeaseHeld: false });
    expect(passing).toEqual({ checks: 1, failed: 0, messagesSent: 1, isLeaseHeld: false });
    expect(secondary.listRecordedRequests()).toHaveLength(2);
    expect(primary.listRecordedRequests()).toHaveLength(0);
    const [failureCard, recoveredCard] = readSlackBodies(slack);
    expect(failureCard?.attachments).toHaveLength(1);
    expect(failureCard?.attachments[0]?.title).toContain('status');
    expect(recoveredCard?.attachments).toHaveLength(1);
    expect(recoveredCard?.attachments[0]?.title).toContain('status');
    expect(recoveredCard?.attachments[0]?.text).not.toBe(failureCard?.attachments[0]?.text);
    const keys = [...s3Client.objects.keys()].sort();
    expect(keys).toEqual([
      `${bucket}/monitor-state.json`,
      `${bucket}/reports/2026-12-12T10-00-00.000Z.html`,
      `${bucket}/reports/2026-12-12T10-01-00.000Z.html`,
    ]);
    const bundledRuntime: unknown = await import(
      pathToFileURL(join(bundle.directory, 'function', 'index.mjs')).href
    );
    expect(bundledRuntime).toHaveProperty('handler');
  });

  it('m16-aws-acceptance-3', async () => {
    const primary = await startTarget([500]);
    const slack = await startSlack(1);
    const bundle = await buildLambdaAcceptanceBundle({
      scratchRoot,
      runtimeDirectory,
      fixtureDirectory: statusChecks,
      origins: { PRIMARY_ORIGIN: primary.origin, SECONDARY_ORIGIN: primary.origin },
      name: 'status-bundle-3',
      deno: null,
    });
    stubFunctionEnvironment({
      SLACK_HOOK: `${slack.origin}/hook`,
      API_TOKEN: sentinels.values[0] ?? '',
    });
    const s3Client = new InMemoryS3ObjectClient();
    const handler = createAcceptanceHandler(s3Client, bundle.data);
    const template = join(scratchRoot, 'deploy');
    const init = writeDeployTemplate(scratchRoot);

    const summary = await handler();

    expect(init.diagnostics).toEqual([]);
    expect(summary.failed).toBe(1);
    expect(primary.listRecordedRequests()).toHaveLength(1);
    expect(JSON.stringify(primary.listRecordedRequests()[0]?.headers)).toContain(
      sentinels.values[0] ?? '',
    );
    const bundled = readdirSync(bundle.directory, { recursive: true, withFileTypes: true })
      .filter((entry) => entry.isFile())
      .map((entry) => join(entry.parentPath, entry.name));
    expect(bundled.length).toBeGreaterThan(0);
    expect(await sentinels.scanFiles([...bundled, join(template, 'template.yaml')])).toEqual([]);
    expect(sentinels.scanTexts([...s3Client.objects.values()])).toEqual([]);
    expect(sentinels.scanTexts(slack.listRecordedRequests().map(({ body }) => body))).toEqual([]);
    expect(readFileSync(join(template, 'template.yaml'), 'utf8')).not.toContain('sk_live_');
  });
});
