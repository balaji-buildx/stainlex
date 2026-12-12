import { createDiagnosticsModule } from '@stainlex/diagnostics';
import { createSourcePositionsModule } from '@stainlex/source-positions';
import { Ajv } from 'ajv';
import { describe, expect, it } from 'vitest';

import { SpecPointerService } from '@stainlex/openapi';

import { AjvCompilingValidatorSource } from './services/ajv-compiling.validator-source.js';
import type { IMonitorModuleParts } from './interfaces/i-monitor-module-parts.js';
import type { IMonitorRunReport } from './interfaces/i-monitor-run-report.js';
import { createMonitorModule } from './monitor.module.js';
import { monitorCheckFileSchema } from './schemas/monitor-check-file.schema.js';
import { monitorRunReportSchema } from './schemas/monitor-run-report.schema.js';
import { FileRunReportStore } from './services/file.run-report-store.js';
import { JsonFileMonitorStateStore } from './services/json-file.monitor-state-store.js';
import { NodeHttpRequester } from './services/node.http-requester.js';
import { NodeMonitorFileSource } from './services/node.monitor-file-source.js';
import { GlobalTimer } from './services/global.timer.js';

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

describe('createMonitorModule (F48, task 912)', () => {
  it('rejects every monitor command until its task lands, and serves both schemas', async () => {
    const parts: IMonitorModuleParts = {
      clock: { now: () => new Date(0) },
      monotonicClock: { nowMs: () => 0 },
      httpRequester: new NodeHttpRequester({ nowMs: () => 0 }),
      slackNotifier: { post: () => Promise.reject(new Error('no Slack post here')) },
      stateStore: new JsonFileMonitorStateStore(new AjvCompilingValidatorSource()),
      reportStore: new FileRunReportStore(),
      scriptSandbox: { runScript: () => Promise.reject(new Error('no script runs here')) },
      fileSource: new NodeMonitorFileSource(),
      timer: new GlobalTimer(),
      yamlSourceService: createSourcePositionsModule().yamlSourceService,
      diagnosticsModule: createDiagnosticsModule(),
      generatorVersion: '0.0.0',
      loadApiModel: { load: () => Promise.resolve(null) },
      specPointerService: new SpecPointerService(),
      validatorSource: new AjvCompilingValidatorSource(),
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
    const generated = await monitor.generate({
      buildSource,
      outputDirectory: 'monitors/generated',
      isDryRun: true,
    });
    expect(generated.isFailing).toBe(true);
    expect(generated.diagnostics.map(({ code }) => code)).toEqual(['Monitor/ApiModelUnavailable']);
    expect(monitor.explain(report)).toEqual({ checks: [] });
  });
});
