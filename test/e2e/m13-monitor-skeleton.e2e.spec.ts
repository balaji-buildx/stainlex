import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { createSourcePositionsModule } from '@stainlex/source-positions';
import { Ajv } from 'ajv';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import {
  createConformanceModule,
  ScriptedAction,
  type IScriptedServerHandle,
} from '../../packages/conformance/src/index.js';
import { monitorRunReportSchema } from '../../packages/monitor/src/schemas/monitor-run-report.schema.js';
import { runCli, testTimeoutMs } from './e2e-support.js';

/**
 * The F48 walking skeleton (M13 task 915), end to end: `stainlex monitor run` loads a check file, runs one
 * request step with a status assertion against a scripted server, prints the run report and sets the exit code.
 */

const { scriptedServer } = createConformanceModule(
  createSourcePositionsModule().yamlSourceService,
  {
    run: () => Promise.reject(new Error('this spec runs no driver')),
  },
);
const scratchDirectory = mkdtempSync(join(tmpdir(), 'stainlex-monitor-skeleton-'));
let server: IScriptedServerHandle;

/**
 * Writes the one check file of a scenario.
 *
 * @param scenario - the scenario's directory name.
 * @param path - the route the check requests.
 * @returns the check directory.
 */
function writeCheck(scenario: string, path: string): string {
  const directory = join(scratchDirectory, scenario);
  mkdirSync(directory, { recursive: true });
  writeFileSync(
    join(directory, 'cards.monitor.yml'),
    [
      'name: cards',
      'steps:',
      '  - request:',
      '      method: GET',
      `      url: ${server.origin}${path}`,
      '    assert:',
      '      - source: status',
      '        is: equals',
      '        value: 200',
      '',
    ].join('\n'),
  );
  return directory;
}

/**
 * Runs `stainlex monitor run --format json` over a check directory.
 *
 * @param directory - the check directory.
 * @returns how the CLI ended.
 */
function runMonitor(directory: string): ReturnType<typeof runCli> {
  return runCli(scratchDirectory, [
    '--format',
    'json',
    'monitor',
    'run',
    '--dir',
    directory,
    '--state',
    join(directory, 'state.json'),
    '--no-notify',
  ]);
}

describe('stainlex monitor run, the walking skeleton (F48, task 915)', () => {
  beforeAll(async () => {
    server = await scriptedServer.start([
      {
        method: 'GET',
        path: '/ok',
        responses: [{ action: ScriptedAction.respond, status: 200, body: {} }],
      },
      {
        method: 'GET',
        path: '/broken',
        responses: [{ action: ScriptedAction.respond, status: 500, body: {} }],
      },
    ]);
  });

  afterAll(async () => {
    await server.stop();
    rmSync(scratchDirectory, { recursive: true, force: true });
  });

  it(
    'passes a status check against the scripted server and exits 0',
    async () => {
      const outcome = await runMonitor(writeCheck('passing', '/ok'));
      expect(outcome.exitCode).toBe(0);
      expect(JSON.parse(outcome.stdout)).toMatchObject({
        isFailing: false,
        checks: [{ name: 'cards', status: 'passed' }],
      });
    },
    testTimeoutMs,
  );

  it(
    'fails a 500 and exits 1',
    async () => {
      const outcome = await runMonitor(writeCheck('failing', '/broken'));
      expect(outcome.exitCode).toBe(1);
      expect(JSON.parse(outcome.stdout)).toMatchObject({
        isFailing: true,
        checks: [{ name: 'cards', status: 'failed' }],
      });
    },
    testTimeoutMs,
  );

  it(
    'prints a report that validates against the run report schema',
    async () => {
      const outcome = await runMonitor(writeCheck('schema', '/ok'));
      const ajv = new Ajv({ allErrors: true, allowUnionTypes: true });
      const isValid = ajv.validate(monitorRunReportSchema, JSON.parse(outcome.stdout));
      expect(ajv.errorsText(ajv.errors)).toBe('No errors');
      expect(isValid).toBe(true);
    },
    testTimeoutMs,
  );
});
