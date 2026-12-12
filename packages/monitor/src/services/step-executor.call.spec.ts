import {
  createConformanceModule,
  ScriptedAction,
  type IScriptedServerHandle,
} from '@stainlex/conformance';
import { createSourcePositionsModule } from '@stainlex/source-positions';
import { afterEach, beforeAll, describe, expect, it } from 'vitest';

import { SpecPointerService } from '@stainlex/openapi';
import { MonitorFailureKind } from '../enums/monitor-failure-kind.enum.js';
import { MonitorStepStatus } from '../enums/monitor-step-status.enum.js';
import type { IMonitorApiModel } from '../interfaces/i-monitor-api-model.js';
import type { IMonitorStepConfig } from '../interfaces/i-monitor-step-config.js';
import type { IStepContext } from '../interfaces/i-step-context.js';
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
const tokenValue = 'tok-call-secret-value';
let apiModel: IMonitorApiModel;

beforeAll(async () => {
  apiModel = await buildCardsApiModel();
});

afterEach(async () => {
  await Promise.all(stops.splice(0).map((stop) => stop()));
});

/** A context whose base URL is the scripted server and whose redaction set holds the token. */
function contextOf(origin: string): IStepContext {
  const context = cardsStepContext(apiModel, { CARDS_TOKEN: tokenValue });
  return {
    ...context,
    baseUrl: origin,
    redactionSet: { secrets: [{ name: 'CARDS_TOKEN', value: tokenValue }] },
  };
}

/** Runs one step on a real requester restricted to loopback. */
function run(
  config: IMonitorStepConfig,
  context: IStepContext,
): ReturnType<StepExecutorService['execute']> {
  const clock = new FakeClock();
  const executor = new StepExecutorService(
    new LoopbackOnlyHttpRequester(new NodeHttpRequester(clock)),
    new FakeTimer(clock),
    new RefusingScriptSandbox(),
    new SpecPointerService(),
  );
  return executor.execute({ config, index: 1, label: 'step', timeoutMs: 5000 }, context, signal);
}

describe('StepExecutorService call steps (F48, task 934)', () => {
  it('sends cards.retrieve and keeps the operation reference', async () => {
    const handle: IScriptedServerHandle = await scriptedServer.start([
      {
        method: 'GET',
        path: '/cards/c1',
        responses: [{ action: ScriptedAction.respond, status: 200, body: { id: 'c1' } }],
      },
    ]);
    stops.push(() => handle.stop());
    const execution = await run(
      { call: 'cards.retrieve', with: { card_id: 'c1' }, assert: [] },
      contextOf(handle.origin),
    );
    expect(execution.result.status).toBe(MonitorStepStatus.passed);
    expect(execution.operation?.specPointer).toBe('/paths/~1cards~1{card_id}/get');
    expect(JSON.stringify(execution.result)).not.toContain(tokenValue);
  });

  it('sends them on a call step', async () => {
    const handle: IScriptedServerHandle = await scriptedServer.start([
      {
        method: 'GET',
        path: '/cards/c1',
        responses: [{ action: ScriptedAction.respond, status: 200, body: { id: 'c1' } }],
      },
    ]);
    stops.push(() => handle.stop());
    const context = {
      ...contextOf(handle.origin),
      defaultHeaders: { 'user-agent': 'stainlex-monitor/1.2.3', 'x-stainlex-monitor-step': '1' },
      environmentHeaders: { 'User-Agent': 'customer-agent' },
    };
    await run({ call: 'cards.retrieve', with: { card_id: 'c1' }, assert: [] }, context);
    const [sent] = handle.listRecordedRequests();
    expect(sent?.headers['user-agent']).toBe('customer-agent');
    expect(sent?.headers['x-stainlex-monitor-step']).toBe('1');
  });

  it('fails a call to an unknown operation as a configuration failure naming the nearest', async () => {
    const execution = await run({ call: 'card.retrieve' }, contextOf('http://127.0.0.1:9'));
    expect(execution.result.status).toBe(MonitorStepStatus.failed);
    expect(execution.result.failure?.kind).toBe(MonitorFailureKind.configuration);
    expect(execution.result.failure?.reason).toContain('cards.retrieve');
  });
});
