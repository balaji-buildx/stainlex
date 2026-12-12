import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { SpecPointerService } from '@stainlex/openapi';
import { createSourcePositionsModule } from '@stainlex/source-positions';
import type { IClock } from '@stainlex/writer-kit';
import { afterAll, describe, expect, it } from 'vitest';

import { MonitorCheckStatus } from '../enums/monitor-check-status.enum.js';
import type { IMonitorHttpExchange } from '../interfaces/i-monitor-http-exchange.js';
import type { IMonitorHttpRequest } from '../interfaces/i-monitor-http-request.js';
import { createMonitorRunner } from '../monitor-run.wiring.js';
import { createRunscopeImportService } from '../runscope-import.wiring.js';
import { FakeClock, FakeTimer } from '../test-support/fake-time.spec-support.js';
import { RefusingScriptSandbox } from '../test-support/refusing-script-sandbox.spec-support.js';
import { AjvCompilingValidatorSource } from './ajv-compiling.validator-source.js';
import { GlobalRandom } from './global.random.js';
import { NodeMonitorFileSource } from './node.monitor-file-source.js';
import { NoRunLease } from './no.run-lease.js';

/**
 * An imported Runscope subtest runs as imported (F48, import hardening fix round 1, 2026-12-12): the caller reads the
 * subtest's result variables under its own names (`variables.emailFromResponse` as `userEmail`), and its Basic auth
 * reads them, with no edit to any imported file. Hand-written fixture in the real export's shapes.
 */

const directory = mkdtempSync(join(tmpdir(), 'stainlex-import-runs-'));
const clock: IClock = { now: () => new Date('2026-12-12T00:00:00.000Z') };

afterAll(() => {
  rmSync(directory, { recursive: true, force: true });
});

const createUser = {
  trigger_url: 'https://api.runscope.com/radar/00000000-0000-4000-8000-0000000000a1/trigger',
  name: 'Create User',
  version: '1.0',
  exported_at: 1575567199,
  description: null,
  steps: [
    {
      step_type: 'request',
      method: 'POST',
      url: 'https://api.example.test/users',
      headers: {},
      auth: {},
      assertions: [{ source: 'response_status', comparison: 'equal_number', value: 200 }],
      variables: [
        { source: 'response_json', property: 'Email', name: 'emailFromResponse' },
        { source: 'response_json', property: 'Password', name: 'passwordFromRequest' },
      ],
      scripts: [],
      before_scripts: [],
    },
  ],
};

const getProject = {
  trigger_url: 'https://api.runscope.com/radar/00000000-0000-4000-8000-0000000000a2/trigger',
  name: 'Get Project',
  version: '1.0',
  exported_at: 1575567199,
  description: null,
  steps: [
    {
      step_type: 'subtest',
      test_uuid: '00000000-0000-4000-8000-0000000000a1',
      bucket_key: 'bucket1',
      environment_uuid: '',
      use_parent_environment: true,
      trigger_token: null,
      params: [],
      assertions: [
        { source: 'response_json', property: 'result', comparison: 'equal', value: 'pass' },
      ],
      variables: [
        { source: 'response_json', property: 'variables.emailFromResponse', name: 'userEmail' },
        {
          source: 'response_json',
          property: 'variables.passwordFromRequest',
          name: 'userPassword',
        },
      ],
      scripts: [],
      before_scripts: [],
    },
    {
      step_type: 'request',
      method: 'GET',
      url: 'https://api.example.test/projects',
      headers: {},
      auth: { auth_type: 'basic', username: '{{userEmail}}', password: '{{userPassword}}' },
      assertions: [{ source: 'response_status', comparison: 'equal_number', value: 200 }],
      variables: [],
      scripts: [],
      before_scripts: [],
    },
  ],
};

/** Answers every request 200 with the user the first test reads. */
const answer = (): Promise<IMonitorHttpExchange> =>
  Promise.resolve({
    status: 200,
    headers: { 'content-type': 'application/json' },
    body: new TextEncoder().encode('{"Email":"ada@example.test","Password":"pw-1"}'),
    timeMs: 1,
    failure: null,
  });

describe('an imported Runscope subtest runs with no edit (F48, 2026-12-12)', () => {
  it('passes, sending Basic auth built from the variables the subtest renamed', async () => {
    const exportPath = join(directory, 'tests.json');
    writeFileSync(exportPath, JSON.stringify([createUser, getProject]));
    const monitors = join(directory, 'monitors');
    const imported = await createRunscopeImportService({
      clock,
      httpRequester: { send: () => Promise.reject(new Error('a file import sends nothing')) },
      generatorVersion: '0.0.0',
    }).importRunscope({
      filePaths: [exportPath],
      bucketKey: null,
      tokenVariable: 'RUNSCOPE_ACCESS_TOKEN',
      apiBaseUrl: 'http://127.0.0.1:9',
      outputDirectory: monitors,
      isDryRun: false,
      environment: {},
    });
    expect(imported.diagnostics).toEqual([]);
    expect(imported.fidelity.every(({ manual }) => manual === 0)).toBe(true);

    const sent: IMonitorHttpRequest[] = [];
    const fakeClock = new FakeClock();
    const report = await createMonitorRunner({
      clock: fakeClock,
      monotonicClock: fakeClock,
      httpRequester: {
        send: (request) => {
          sent.push(request);
          return answer();
        },
      },
      slackNotifier: { post: () => Promise.reject(new Error('no Slack post here')) },
      stateStore: {
        read: () =>
          Promise.resolve({
            state: { schemaVersion: 1, checks: [] },
            problem: null,
            revision: null,
          }),
        write: () => Promise.resolve({ isWritten: true, problem: null, isConflict: false }),
      },
      reportStore: { write: () => Promise.resolve(), prune: () => Promise.resolve() },
      scriptSandbox: new RefusingScriptSandbox(),
      fileSource: new NodeMonitorFileSource(),
      timer: new FakeTimer(fakeClock),
      yamlSourceService: createSourcePositionsModule().yamlSourceService,
      specPointerService: new SpecPointerService(),
      generatorVersion: '1.2.3',
      loadApiModel: { load: () => Promise.resolve(null) },
      validatorSource: new AjvCompilingValidatorSource(),
      runLease: new NoRunLease(),
      random: new GlobalRandom(),
    }).run(
      {
        checkDirectory: monitors,
        statePath: join(directory, 'state.json'),
        names: ['get-project'],
        isDueOnly: false,
        environmentName: null,
        label: null,
        runnerIntervalMs: null,
        runnerLabel: null,
        isNotifying: false,
        repositoryRoot: directory,
        reportPath: null,
        overlapSkippedByName: new Map(),
        environment: {},
        buildSource: {
          startDirectory: directory,
          configOverride: null,
          specOverrides: [],
          isVerbose: false,
          allowRemoteRefs: false,
        },
      },
      new AbortController().signal,
    );

    expect(report.diagnostics).toEqual([]);
    expect(report.checks.map(({ name, status }) => [name, status])).toEqual([
      ['get-project', MonitorCheckStatus.passed],
    ]);
    expect(sent.map(({ method, url }) => `${method} ${url}`)).toEqual([
      'POST https://api.example.test/users',
      'GET https://api.example.test/projects',
    ]);
    const credential = Buffer.from('ada@example.test:pw-1', 'utf8').toString('base64');
    expect(sent[1]?.headers.authorization).toBe(`Basic ${credential}`);
  });
});
