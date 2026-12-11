import {
  createConformanceModule,
  ScriptedAction,
  type IScriptedServerHandle,
} from '@stainlex/conformance';
import type { IJsonObject } from '@stainlex/config';
import { DiagnosticSeverity } from '@stainlex/diagnostics';
import { createSourcePositionsModule } from '@stainlex/source-positions';
import { afterEach, beforeAll, describe, expect, it } from 'vitest';

import { SpecPointerService } from '@stainlex/openapi';
import { MonitorStepStatus } from '../enums/monitor-step-status.enum.js';
import type { IMonitorApiModel } from '../interfaces/i-monitor-api-model.js';
import type { IMonitorStepConfig } from '../interfaces/i-monitor-step-config.js';
import { FakeClock, FakeTimer } from '../test-support/fake-time.spec-support.js';
import { LoopbackOnlyHttpRequester } from '../test-support/loopback-only.spec-support.js';
import { NodeHttpRequester } from './node.http-requester.js';
import { buildCardsApiModel, cardsStepContext } from './operation-model.spec-support.js';
import { StepExecutorService } from './step-executor.service.js';
import { RefusingScriptSandbox } from '../test-support/refusing-script-sandbox.spec-support.js';

const { scriptedServer } = createConformanceModule(
  createSourcePositionsModule().yamlSourceService,
  { run: () => Promise.reject(new Error('this spec runs no driver')) },
);
const stops: Array<() => Promise<void>> = [];
const signal = new AbortController().signal;
const secretValue = 'sk-live-schema-secret';
let apiModel: IMonitorApiModel;

beforeAll(async () => {
  apiModel = await buildCardsApiModel();
});

afterEach(async () => {
  await Promise.all(stops.splice(0).map((stop) => stop()));
});

/** Serves `GET <path>` with the body and runs the step against it. */
async function assertAgainst(
  config: IMonitorStepConfig,
  body: IJsonObject,
  path = '/cards/c1',
): Promise<ReturnType<StepExecutorService['execute']>> {
  const handle: IScriptedServerHandle = await scriptedServer.start([
    {
      method: 'GET',
      path,
      responses: [{ action: ScriptedAction.respond, status: 200, body }],
    },
  ]);
  stops.push(() => handle.stop());
  const clock = new FakeClock();
  const executor = new StepExecutorService(
    new LoopbackOnlyHttpRequester(new NodeHttpRequester(clock)),
    new FakeTimer(clock),
    new RefusingScriptSandbox(),
    new SpecPointerService(),
  );
  const context = {
    ...cardsStepContext(apiModel, { CARDS_TOKEN: 'tok-schema' }),
    baseUrl: handle.origin,
    redactionSet: { secrets: [{ name: 'TOKEN', value: secretValue }] },
  };
  return executor.execute({ config, index: 1, label: 'step', timeoutMs: 5000 }, context, signal);
}

describe('StepExecutorService matchesSchema (F48, task 935)', () => {
  it('runs matchesSchema on a call step against its own operation', async () => {
    const execution = await assertAgainst(
      { call: 'cards.retrieve', with: { card_id: 'c1' }, assert: [{ matchesSchema: true }] },
      { id: 'c1', nickname: null },
    );
    expect(execution.result.assertions[0]?.status).toBe(MonitorStepStatus.passed);
  });

  it('fails a request step whose field drifted from string to number', async () => {
    const execution = await assertAgainst(
      { request: { method: 'GET', path: '/cards/c1' }, assert: [{ matchesSchema: true }] },
      { id: 42 },
    );
    expect(execution.result.status).toBe(MonitorStepStatus.failed);
    expect(execution.result.assertions[0]).toMatchObject({
      status: MonitorStepStatus.failed,
      actual: 'at /id: expected string, got 42',
    });
  });

  it('redacts a secret in the drifted value', async () => {
    const execution = await assertAgainst(
      { request: { method: 'GET', path: '/cards/c1' }, assert: [{ matchesSchema: true }] },
      { id: { token: secretValue } },
    );
    expect(JSON.stringify(execution.result)).not.toContain(secretValue);
  });

  it('raises OperationNotFound for an unknown path', async () => {
    const execution = await assertAgainst(
      { request: { method: 'GET', path: '/nope/c1' }, assert: [{ matchesSchema: true }] },
      { id: 'c1' },
      '/nope/c1',
    );
    expect(execution.result.assertions[0]).toMatchObject({
      status: MonitorStepStatus.failed,
      actual: expect.stringContaining('Monitor/OperationNotFound') as string,
    });
    expect(execution.diagnostics.map(({ code, severity }) => [code, severity])).toEqual([
      ['Monitor/OperationNotFound', DiagnosticSeverity.warning],
    ]);
  });

  it('matches by the URL path, never throwing, when the base URL is not absolute (final review A-I1)', async () => {
    const handle = await scriptedServer.start([
      {
        method: 'GET',
        path: '/cards/c1',
        responses: [{ action: ScriptedAction.respond, status: 200, body: { id: 'c1' } }],
      },
    ]);
    stops.push(() => handle.stop());
    const clock = new FakeClock();
    const executor = new StepExecutorService(
      new LoopbackOnlyHttpRequester(new NodeHttpRequester(clock)),
      new FakeTimer(clock),
      new RefusingScriptSandbox(),
      new SpecPointerService(),
    );
    const context = { ...cardsStepContext(apiModel, {}), baseUrl: '/v1' };
    const execution = await executor.execute(
      {
        config: {
          request: { method: 'GET', url: `${handle.origin}/cards/c1` },
          assert: [{ matchesSchema: true }],
        },
        index: 1,
        label: 'step',
        timeoutMs: 5000,
      },
      context,
      signal,
    );
    expect(execution.result.assertions[0]?.status).toBe(MonitorStepStatus.passed);
  });
});
