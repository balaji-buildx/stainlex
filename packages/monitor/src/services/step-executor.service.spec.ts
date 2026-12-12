import {
  createConformanceModule,
  ScriptedAction,
  type IScriptedServerHandle,
} from '@stainlex/conformance';
import { createSourcePositionsModule } from '@stainlex/source-positions';
import { afterEach, describe, expect, it } from 'vitest';

import { SpecPointerService } from '@stainlex/openapi';

import { AssertionSource } from '../enums/assertion-source.enum.js';
import { ComparisonOperator } from '../enums/comparison-operator.enum.js';
import { ExtractionSource } from '../enums/extraction-source.enum.js';
import { MonitorFailureKind } from '../enums/monitor-failure-kind.enum.js';
import { MonitorStepStatus } from '../enums/monitor-step-status.enum.js';
import type { ILoadedStep } from '../interfaces/i-loaded-step.js';
import type { IMonitorStepConfig } from '../interfaces/i-monitor-step-config.js';
import type { IStepContext } from '../interfaces/i-step-context.js';
import { FakeClock, FakeTimer } from '../test-support/fake-time.spec-support.js';
import { LoopbackOnlyHttpRequester } from '../test-support/loopback-only.spec-support.js';
import { AjvCompilingValidatorSource } from './ajv-compiling.validator-source.js';
import { NodeHttpRequester } from './node.http-requester.js';
import { RequestBuilderService } from './request-builder.service.js';
import { StepExecutorService } from './step-executor.service.js';
import { RefusingScriptSandbox } from '../test-support/refusing-script-sandbox.spec-support.js';

const { scriptedServer } = createConformanceModule(
  createSourcePositionsModule().yamlSourceService,
  { run: () => Promise.reject(new Error('this spec runs no driver')) },
);
const stops: Array<() => Promise<void>> = [];
const signal = new AbortController().signal;
const secretValue = 'sk-live-secret-value';

afterEach(async () => {
  await Promise.all(stops.splice(0).map((stop) => stop()));
});

/** Starts a scripted server answering one route with a JSON body. */
async function startServer(method: string, path: string): Promise<IScriptedServerHandle> {
  const handle = await scriptedServer.start(
    [{ method, path }].map((route) => ({
      ...route,
      responses: [
        {
          action: ScriptedAction.respond,
          status: 200,
          body: { id: 42, token: secretValue },
          headers: { 'x-request-id': 'r-1' },
        },
      ],
    })),
  );
  stops.push(() => handle.stop());
  return handle;
}

/** A step context over the given base URL and extra variables. */
function contextOf(baseUrl: string | null, extracted: Record<string, string> = {}): IStepContext {
  return {
    scope: {
      builtIns: baseUrl === null ? {} : { baseUrl },
      environmentVariables: {},
      checkVariables: { who: 'ada' },
      extracted,
      environment: {},
    },
    baseUrl,
    environmentHeaders: { 'x-env': 'dev', 'X-Both': 'env' },
    defaultHeaders: {},
    defaultTimeoutMs: 5000,
    redactionSet: { secrets: [{ name: 'API_KEY', value: secretValue }] },
    allowedHosts: [],
    apiModel: null,
    validatorSource: new AjvCompilingValidatorSource(),
    schemaCache: new Map(),
  };
}

/** A loaded step over a config. */
function stepOf(config: IMonitorStepConfig): ILoadedStep {
  return { config, index: 1, label: 'step', timeoutMs: 5000 };
}

/** An executor over a real requester, restricted to loopback, and a fake timer. */
function executorOf(clock = new FakeClock()): { executor: StepExecutorService; timer: FakeTimer } {
  const timer = new FakeTimer(clock);
  const requester = new LoopbackOnlyHttpRequester(new NodeHttpRequester(clock));
  return {
    executor: new StepExecutorService(
      requester,
      timer,
      new RefusingScriptSandbox(),
      new SpecPointerService(),
    ),
    timer,
  };
}

describe('RequestBuilderService and StepExecutorService (F48, task 933)', () => {
  it('joins path to baseUrl without a double slash', async () => {
    const built = await new RequestBuilderService().build(
      { method: 'get', path: '/v1/cards', query: { owner: '{{who}}', page: '2' } },
      contextOf('http://127.0.0.1:9/api/'),
    );
    expect(built.request?.url).toBe('http://127.0.0.1:9/api/v1/cards?owner=ada&page=2');
    expect(built.request?.method).toBe('GET');
    expect(built.request?.headers).toEqual({ 'x-env': 'dev', 'x-both': 'env' });
  });

  it('lets a step header replace an environment header and json keep a set content type', async () => {
    const built = await new RequestBuilderService().build(
      {
        method: 'POST',
        url: 'http://127.0.0.1:9/x',
        headers: { 'X-BOTH': 'step', 'Content-Type': 'application/vnd.api+json' },
        json: { name: '{{who}}' },
      },
      contextOf(null),
    );
    expect(built.request?.headers['x-both']).toBe('step');
    expect(built.request?.headers['content-type']).toBe('application/vnd.api+json');
    expect(new TextDecoder().decode(built.request?.body ?? new Uint8Array())).toBe(
      '{"name":"ada"}',
    );
  });

  it('sends multipart with a file name', async () => {
    const handle = await startServer('POST', '/up');
    const { executor } = executorOf();
    const execution = await executor.execute(
      stepOf({
        request: {
          method: 'POST',
          path: '/up',
          multipart: [
            { name: 'note', value: 'hi {{who}}' },
            { name: 'file', value: 'abc', fileName: 'a.txt', contentType: 'text/plain' },
          ],
        },
      }),
      contextOf(handle.origin),
      signal,
    );
    expect(execution.result.status).toBe(MonitorStepStatus.passed);
    const [recorded] = handle.listRecordedRequests();
    expect(recorded?.headers['content-type']).toMatch(/^multipart\/form-data; boundary=/);
    expect(recorded?.body).toContain('name="note"');
    expect(recorded?.body).toContain('hi ada');
    expect(recorded?.body).toContain('filename="a.txt"');
    expect(recorded?.body).toContain('Content-Type: text/plain');
  });

  it('fails as unresolvedVariable before sending', async () => {
    const handle = await startServer('GET', '/x');
    const { executor } = executorOf();
    const execution = await executor.execute(
      stepOf({ request: { method: 'GET', path: '/x', headers: { a: '{{nope}}' } } }),
      contextOf(handle.origin),
      signal,
    );
    expect(execution.result.status).toBe(MonitorStepStatus.failed);
    expect(execution.result.failure).toEqual({
      kind: MonitorFailureKind.unresolvedVariable,
      reason: 'no value for nope',
    });
    expect(handle.listRecordedRequests()).toHaveLength(0);
  });

  it('runs every assertion after the first failure', async () => {
    const handle = await startServer('GET', '/x');
    const { executor } = executorOf();
    const execution = await executor.execute(
      stepOf({
        request: { method: 'GET', path: '/x' },
        assert: [
          { source: AssertionSource.status, is: ComparisonOperator.equals, value: 500 },
          { source: AssertionSource.json, path: '$.id', is: ComparisonOperator.equals, value: 42 },
          {
            source: AssertionSource.json,
            path: '$.token',
            is: ComparisonOperator.equals,
            value: 'x',
          },
          { matchesSchema: true },
        ],
        extract: [{ from: ExtractionSource.json, path: '$.id', as: 'cardId' }],
      }),
      contextOf(handle.origin),
      signal,
    );
    expect(execution.result.assertions.map((assertion) => assertion.status)).toEqual([
      MonitorStepStatus.failed,
      MonitorStepStatus.passed,
      MonitorStepStatus.failed,
      MonitorStepStatus.skipped,
    ]);
    expect(execution.result.status).toBe(MonitorStepStatus.failed);
    expect(execution.result.failure).toBeNull();
    expect(execution.extracted).toEqual({ cardId: '42' });
    expect(execution.result.extracted).toEqual(['cardId']);
    expect(JSON.stringify(execution.result)).not.toContain(secretValue);
  });

  it('fails a step whose exchange failed', async () => {
    const handle = await startServer('GET', '/x');
    const origin = handle.origin;
    await handle.stop();
    const { executor } = executorOf();
    const execution = await executor.execute(
      stepOf({ request: { method: 'GET', path: '/x' } }),
      contextOf(origin),
      signal,
    );
    expect(execution.result.failure?.kind).toBe(MonitorFailureKind.network);
    expect(execution.result.response).toBeNull();
    expect(execution.exchange).toBeNull();
  });

  it('pauses on the timer, not the wall clock', async () => {
    const clock = new FakeClock();
    const { executor, timer } = executorOf(clock);
    const execution = await executor.execute(stepOf({ pause: '90s' }), contextOf(null), signal);
    expect(timer.waits).toEqual([90_000]);
    expect(clock.nowMs()).toBe(90_000);
    expect(execution.result.status).toBe(MonitorStepStatus.passed);
  });

  it('fails a call step as a configuration failure until task 934', async () => {
    const { executor } = executorOf();
    const execution = await executor.execute(
      stepOf({ call: 'cards.retrieve' }),
      contextOf(null),
      signal,
    );
    expect(execution.result.failure?.kind).toBe(MonitorFailureKind.configuration);
  });
});
