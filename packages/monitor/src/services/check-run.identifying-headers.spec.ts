import {
  createConformanceModule,
  ScriptedAction,
  type IRecordedRequest,
  type IScriptedServerHandle,
} from '@stainlex/conformance';
import { createSourcePositionsModule } from '@stainlex/source-positions';
import { afterEach, describe, expect, it } from 'vitest';

import { SpecPointerService } from '@stainlex/openapi';
import type { ICheckRunContext } from '../interfaces/i-check-run-context.js';
import type { ILoadedCheck } from '../interfaces/i-loaded-check.js';
import { FakeClock, FakeTimer } from '../test-support/fake-time.spec-support.js';
import { LoopbackOnlyHttpRequester } from '../test-support/loopback-only.spec-support.js';
import { RefusingScriptSandbox } from '../test-support/refusing-script-sandbox.spec-support.js';
import { AjvCompilingValidatorSource } from './ajv-compiling.validator-source.js';
import { buildCheckFileLoader, writeMonitorDirectory } from './check-file-loader.spec-support.js';
import { CheckRunService } from './check-run.service.js';
import { NodeHttpRequester } from './node.http-requester.js';
import { StepExecutorService } from './step-executor.service.js';

const { scriptedServer } = createConformanceModule(
  createSourcePositionsModule().yamlSourceService,
  { run: () => Promise.reject(new Error('this spec runs no driver')) },
);
const stops: Array<() => Promise<void>> = [];
const signal = new AbortController().signal;

afterEach(async () => {
  await Promise.all(stops.splice(0).map((stop) => stop()));
});

/** Starts a server whose `/first` fails once, then passes, and whose `/second` always passes. */
async function startServer(): Promise<IScriptedServerHandle> {
  const ok = { action: ScriptedAction.respond, status: 200, body: {} } as const;
  const handle = await scriptedServer.start([
    {
      method: 'GET',
      path: '/first',
      responses: [{ action: ScriptedAction.respond, status: 500, body: {} }, ok],
    },
    { method: 'GET', path: '/second', responses: [ok] },
  ]);
  stops.push(() => handle.stop());
  return handle;
}

/** The check `flow` whose second step names `x-stainlex-monitor-check` itself; the first retries once. */
function flowCheck(origin: string): ILoadedCheck {
  const text = [
    'name: flow',
    'retries: 1',
    'steps:',
    '  - request:',
    '      method: GET',
    `      url: ${origin}/first`,
    '    assert:',
    '      - source: status',
    '        is: equals',
    '        value: 200',
    '  - request:',
    '      method: GET',
    `      url: ${origin}/second`,
    '      headers:',
    '        X-Stainlex-Monitor-Check: mine',
    '',
  ].join('\n');
  const [check] = buildCheckFileLoader().load(
    writeMonitorDirectory({ 'flow.monitor.yml': text }),
  ).checks;
  if (check === undefined) {
    throw new Error('the check file did not load');
  }
  return check;
}

/** A run context whose environment sets the given headers. */
function contextOf(headers: Record<string, string>): ICheckRunContext {
  return {
    preflight: {
      baseUrl: null,
      missingEnvironmentNames: [],
      redactionSet: { secrets: [] },
      allowedHosts: [],
      diagnostics: [],
    },
    environment: {},
    environmentConfig: { variables: {}, headers },
    apiModel: null,
    validatorSource: new AjvCompilingValidatorSource(),
    schemaCache: new Map(),
  };
}

/** Runs the check over a real loopback requester and returns the requests the server saw. */
async function runAndRecord(headers: Record<string, string>): Promise<readonly IRecordedRequest[]> {
  const handle = await startServer();
  const clock = new FakeClock();
  const timer = new FakeTimer(clock);
  const runner = new CheckRunService(
    new StepExecutorService(
      new LoopbackOnlyHttpRequester(new NodeHttpRequester(clock)),
      timer,
      new RefusingScriptSandbox(),
      new SpecPointerService(),
    ),
    timer,
    clock,
    '1.2.3',
  );
  await runner.runCheck(flowCheck(handle.origin), contextOf(headers), signal);
  return handle.listRecordedRequests();
}

describe('identifying headers on check requests (F48)', () => {
  it('sends the stainlex user-agent and identifying headers on a request step', async () => {
    const [first, retried] = await runAndRecord({});
    expect(first?.headers).toMatchObject({
      'user-agent': 'stainlex-monitor/1.2.3',
      'x-stainlex-monitor-check': 'flow',
      'x-stainlex-monitor-step': '1',
      'x-stainlex-monitor-attempt': '1',
    });
    expect(retried?.headers['x-stainlex-monitor-attempt']).toBe('2');
  });

  it('lets an environment header replace the default user-agent', async () => {
    const [first] = await runAndRecord({ 'User-Agent': 'customer-agent' });
    expect(first?.headers['user-agent']).toBe('customer-agent');
    expect(first?.headers['x-stainlex-monitor-check']).toBe('flow');
  });

  it('lets a step header replace an identifying header', async () => {
    const requests = await runAndRecord({ 'x-stainlex-monitor-check': 'from-env' });
    const second = requests.find(({ path }) => path === '/second');
    expect(requests[0]?.headers['x-stainlex-monitor-check']).toBe('from-env');
    expect(second?.headers['x-stainlex-monitor-check']).toBe('mine');
    expect(second?.headers['x-stainlex-monitor-step']).toBe('2');
  });
});
