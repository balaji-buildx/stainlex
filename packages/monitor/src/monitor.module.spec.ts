import { createDiagnosticsModule } from '@stainlex/diagnostics';
import { createSourcePositionsModule } from '@stainlex/source-positions';
import { Ajv } from 'ajv';
import { describe, expect, it } from 'vitest';

import { MonitorCommandNotBuiltException } from './exceptions/monitor-command-not-built.exception.js';
import type { IMonitorModuleParts } from './interfaces/i-monitor-module-parts.js';
import type { IMonitorRunReport } from './interfaces/i-monitor-run-report.js';
import { createMonitorModule } from './monitor.module.js';
import { monitorCheckFileSchema } from './schemas/monitor-check-file.schema.js';
import { monitorRunReportSchema } from './schemas/monitor-run-report.schema.js';
import { MonitorCiProvider } from './enums/monitor-ci-provider.enum.js';
import { NotBuiltHttpRequester } from './services/not-built.http-requester.js';
import { NotBuiltMonitorStateStore } from './services/not-built.monitor-state-store.js';
import { NotBuiltScriptSandbox } from './services/not-built.script-sandbox.js';
import { NotBuiltSlackNotifier } from './services/not-built.slack-notifier.js';
import { NotBuiltTimer } from './services/not-built.timer.js';
import { ScriptPhase } from './enums/script-phase.enum.js';
import type { IHttpRequester } from './ports/http-requester.port.js';
import type { IMonitorStateStore } from './ports/monitor-state-store.port.js';
import type { IScriptSandbox } from './ports/script-sandbox.port.js';
import type { ISlackNotifier } from './ports/slack-notifier.port.js';
import type { ITimer } from './ports/timer.port.js';

/** An empty run report, the argument `explain` needs. */
const emptyReport: IMonitorRunReport = {
  schemaVersion: 1,
  label: 'monitor',
  startedAt: '2026-12-11T00:00:00.000Z',
  finishedAt: '2026-12-11T00:00:00.000Z',
  isFailing: false,
  checks: [],
  notifications: [],
  diagnostics: [],
};

describe('createMonitorModule and the not-built stubs (F48, task 912)', () => {
  const signal = new AbortController().signal;

  it('throws MonitorCommandNotBuiltException from a stub port', async () => {
    const httpRequester: IHttpRequester = new NotBuiltHttpRequester();
    const timer: ITimer = new NotBuiltTimer();
    const slackNotifier: ISlackNotifier = new NotBuiltSlackNotifier();
    const scriptSandbox: IScriptSandbox = new NotBuiltScriptSandbox();
    const stateStore: IMonitorStateStore = new NotBuiltMonitorStateStore();
    const request = {
      method: 'GET',
      url: 'http://127.0.0.1/',
      headers: {},
      body: null,
      timeoutMs: 1,
    };
    await expect(httpRequester.send(request, signal)).rejects.toBeInstanceOf(
      MonitorCommandNotBuiltException,
    );
    await expect(timer.wait(1, signal)).rejects.toBeInstanceOf(MonitorCommandNotBuiltException);
    await expect(
      slackNotifier.post({ webhookUrl: 'http://127.0.0.1/', text: 'x' }, signal),
    ).rejects.toBeInstanceOf(MonitorCommandNotBuiltException);
    const context = {
      request: {
        body: '',
        form: {},
        headers: {},
        host: '127.0.0.1',
        method: 'GET',
        params: {},
        path: '/',
        scheme: 'http',
        sizeBytes: 0,
        url: 'http://127.0.0.1/',
      },
      response: null,
      variables: {},
    };
    await expect(
      scriptSandbox.runScript({
        source: '',
        phase: ScriptPhase.before,
        allowedHosts: [],
        context,
        timeoutMs: 1,
      }),
    ).rejects.toBeInstanceOf(MonitorCommandNotBuiltException);
    expect(() => stateStore.read('state.json')).toThrow(MonitorCommandNotBuiltException);
    expect(() => stateStore.write('state.json', { schemaVersion: 1, checks: [] })).toThrow(
      MonitorCommandNotBuiltException,
    );
  });

  it('rejects every monitor command until its task lands, and serves both schemas', async () => {
    const parts: IMonitorModuleParts = {
      clock: { now: () => new Date(0) },
      monotonicClock: { nowMs: () => 0 },
      httpRequester: new NotBuiltHttpRequester(),
      slackNotifier: new NotBuiltSlackNotifier(),
      stateStore: new NotBuiltMonitorStateStore(),
      scriptSandbox: new NotBuiltScriptSandbox(),
      timer: new NotBuiltTimer(),
      yamlSourceService: createSourcePositionsModule().yamlSourceService,
      diagnosticsModule: createDiagnosticsModule(),
      generatorVersion: '0.0.0',
      loadApiModel: { load: () => Promise.resolve(null) },
    };
    const monitor = createMonitorModule(parts);
    expect(monitor.checkFileSchema).toBe(monitorCheckFileSchema);
    expect(monitor.runReportSchema).toBe(monitorRunReportSchema);
    const report = emptyReport;
    expect(
      new Ajv({ allErrors: true, allowUnionTypes: true }).validate(monitor.runReportSchema, report),
    ).toBe(true);
    const buildSource = {
      startDirectory: '.',
      configOverride: null,
      specOverrides: [],
      isVerbose: false,
      allowRemoteRefs: false,
    };
    await expect(
      monitor.generate({ buildSource, outputDirectory: 'monitors/generated', isDryRun: true }),
    ).rejects.toBeInstanceOf(MonitorCommandNotBuiltException);
    expect(() => monitor.explain(report)).toThrow(MonitorCommandNotBuiltException);
    expect(() =>
      monitor.init({ ci: MonitorCiProvider.github, checkDirectory: 'monitors', outputPath: null }),
    ).toThrow(MonitorCommandNotBuiltException);
    const error = new MonitorCommandNotBuiltException('`monitor run` command');
    expect([error.exitCode, error.code]).toEqual([2, 'monitorCommandNotBuilt']);
  });
});
