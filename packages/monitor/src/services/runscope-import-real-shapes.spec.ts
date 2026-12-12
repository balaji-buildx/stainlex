import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import type { IClock } from '@stainlex/writer-kit';
import { afterAll, describe, expect, it } from 'vitest';

import type { IRunscopeImportOutcome } from '../interfaces/i-runscope-import-outcome.js';
import { createRunscopeImportService } from '../runscope-import.wiring.js';
import { SecretSentinelScanner } from '../test-support/secret-sentinel.spec-support.js';
import { buildCheckFileLoader } from './check-file-loader.spec-support.js';

/**
 * The import-hardening gate (F48, 2026-12-12): a hand-written bucket export with every shape a real Runscope export
 * showed (a 2019 bucket export and 31 public exports, read as evidence and never copied). A string `version`, `null`
 * description, assertion values, trigger token, variable name and `multipart_form`, plain-string scripts and header
 * values, `not_empty`, a subtest of a test the import lacks, Basic auth built from variables, and one literal Basic
 * password planted as a sentinel. One step's extraction has a `null` name, as in the public exports (3 of about 600
 * steps); it is left out with changes, since nothing could read it.
 */

const sentinels = new SecretSentinelScanner(1);
const [plantedPassword = ''] = sentinels.values;
const missingUuid = '00000000-0000-4000-8000-0000000000b2';
const fixedClock: IClock = { now: () => new Date('2026-12-12T00:00:00.000Z') };
const directory = mkdtempSync(join(tmpdir(), 'stainlex-real-shapes-'));

afterAll(() => {
  rmSync(directory, { recursive: true, force: true });
});

/** A request step with the keys and value shapes a real export writes. */
const requestStep = (method: string, path: string, extra: object = {}): object => ({
  step_type: 'request',
  skipped: false,
  method,
  url: `{{baseUrl}}${path}`,
  note: '',
  headers: { Accept: ['application/json'], 'X-Client': 'monitor' },
  form: {},
  args: {},
  body: '',
  data: '',
  binary_body: null,
  graphql_body: {},
  multipart_form: null,
  auth: { auth_type: 'basic', username: '{{userEmail}}', password: '{{userPassword}}' },
  'auth.username': '{{userEmail}}',
  'auth.password': '{{userPassword}}',
  variables: [],
  assertions: [
    { source: 'response_status', comparison: 'equal_number', value: 200 },
    { source: 'response_json', comparison: 'is_a_number', property: 'Id', value: null },
    { source: 'response_json', comparison: 'not_empty', property: 'Name', value: null },
    { source: 'response_json', comparison: 'empty', property: 'Errors', value: null },
    { source: 'response_text', comparison: 'contains', value: 'Name' },
    { source: 'response_time', comparison: 'is_less_than', value: 1000 },
  ],
  scripts: ['var data = JSON.parse(response.body);\nvariables.set("projectId", data.Id);'],
  before_scripts: [],
  ...extra,
});

const subtestStep = {
  step_type: 'subtest',
  skipped: false,
  test_uuid: missingUuid,
  bucket_key: 'otherbucket1',
  environment_uuid: '',
  use_parent_environment: true,
  trigger_token: null,
  params: [],
  note: '',
  assertions: [{ source: 'response_json', property: 'result', comparison: 'equal', value: 'pass' }],
  variables: [{ source: 'response_json', property: 'variables.userEmail', name: 'userEmail' }],
  scripts: [],
  before_scripts: [],
};

const tests = [
  {
    trigger_url: 'https://api.runscope.com/radar/00000000-0000-4000-8000-0000000000a1/trigger',
    name: 'Create Project - 200 Successful',
    version: '1.0',
    exported_at: 1575567199,
    description: null,
    steps: [
      subtestStep,
      requestStep('POST', 'projects.json', { body: '{"Content":"{{projectName}}","Icon":4}' }),
      requestStep('GET', 'projects/{{projectId}}.json', {
        variables: [{ source: 'response_json', property: '', name: null }],
      }),
    ],
  },
  {
    trigger_url: 'https://api.runscope.com/radar/00000000-0000-4000-8000-0000000000a2/trigger',
    name: 'Get Users',
    version: '1.0',
    exported_at: 1575567199,
    description: 'Lists users.',
    steps: [
      requestStep('GET', 'users.json', {
        auth: { auth_type: 'basic', username: 'admin', password: plantedPassword },
        'auth.username': 'admin',
        'auth.password': plantedPassword,
      }),
      { step_type: 'pause', skipped: false, duration: 2, note: '' },
      requestStep('GET', 'users.json?count=10'),
      requestStep('GET', 'users/{{userId}}.json'),
      requestStep('PUT', 'users/{{userId}}.json', { body: '{"FullName":"Ada"}' }),
      requestStep('DELETE', 'users/{{userId}}.json'),
      requestStep('GET', 'users/{{userId}}.json'),
    ],
  },
];

/** The subtest's target, hand-built: a bucket export holds it, its trigger uuid the subtest's `test_uuid`. */
const targetTest = {
  trigger_url: `https://api.runscope.com/radar/${missingUuid}/trigger`,
  name: 'Create User',
  version: '1.0',
  exported_at: 1575567199,
  description: null,
  steps: [
    requestStep('POST', 'users.json', {
      auth: {},
      'auth.username': undefined,
      'auth.password': undefined,
      variables: [{ source: 'response_json', property: 'Email', name: 'userEmail' }],
    }),
  ],
};

/** Imports the tests as one export file into a new folder, as the CLI does, writing every file. */
async function importTests(
  exportTests: readonly object[],
  folder: string,
): Promise<{ outcome: IRunscopeImportOutcome; outputDirectory: string }> {
  const exportPath = join(directory, `${folder}.json`);
  writeFileSync(exportPath, JSON.stringify(exportTests, null, 4));
  const outputDirectory = join(directory, folder);
  const outcome = await createRunscopeImportService({
    clock: fixedClock,
    httpRequester: { send: () => Promise.reject(new Error('a file import sends nothing')) },
    generatorVersion: '0.0.0',
  }).importRunscope({
    filePaths: [exportPath],
    bucketKey: null,
    tokenVariable: 'RUNSCOPE_ACCESS_TOKEN',
    apiBaseUrl: 'http://127.0.0.1:9',
    outputDirectory,
    isDryRun: false,
    environment: {},
  });
  return { outcome, outputDirectory };
}

/** The steps, and those converted (unchanged or with changes), across every test. */
const countConverted = (outcome: IRunscopeImportOutcome): [number, number] => [
  outcome.fidelity.reduce((sum, test) => sum + test.steps, 0),
  outcome.fidelity.reduce((sum, test) => sum + test.unchanged + test.withChanges, 0),
];

describe('the Runscope import gate on real export shapes (F48, 2026-12-12)', () => {
  it('imports, writes no secret, grades a subtest whose target is missing manual, and lists its stub', async () => {
    const { outcome, outputDirectory } = await importTests(tests, 'partial');

    expect(outcome.diagnostics).toEqual([]);
    const written = readdirSync(outputDirectory).sort();
    expect(written).toEqual([
      'create-project-200-successful.monitor.yml',
      'environments.yml',
      'get-users.monitor.yml',
      'runscope-import-report.md',
      `runscope-test-${missingUuid}.monitor.yml`,
    ]);
    expect(await sentinels.scanFiles(written.map((name) => join(outputDirectory, name)))).toEqual(
      [],
    );
    expect(countConverted(outcome)).toEqual([10, 9]);

    const report = readFileSync(join(outputDirectory, 'runscope-import-report.md'), 'utf8');
    expect(report).toContain('## Subtest targets to import');
    expect(report).toContain('Export the whole bucket (Export Now on the bucket dashboard)');
    expect(report).toContain(`\`${missingUuid}\` in bucket \`otherbucket1\``);
    const caller = readFileSync(
      join(outputDirectory, 'create-project-200-successful.monitor.yml'),
      'utf8',
    );
    expect(caller).toContain(`use: runscope-test-${missingUuid}`);
    expect(caller).toContain('basicAuth:');

    const load = buildCheckFileLoader().load(outputDirectory);
    expect(load.diagnostics.filter(({ code }) => code !== 'Monitor/LiteralSecret')).toEqual([]);
    expect(load.checks.map((check) => check.file.name)).toContain('create-project-200-successful');
  });

  it('converts every step of the whole bucket, the subtest target included, with no stub', async () => {
    const { outcome, outputDirectory } = await importTests([targetTest, ...tests], 'whole');

    expect(outcome.diagnostics).toEqual([]);
    expect(countConverted(outcome)).toEqual([11, 11]);
    expect(readdirSync(outputDirectory)).not.toContain(`runscope-test-${missingUuid}.monitor.yml`);
    const caller = readFileSync(
      join(outputDirectory, 'create-project-200-successful.monitor.yml'),
      'utf8',
    );
    expect(caller).toContain('use: create-user');
    expect(buildCheckFileLoader().load(outputDirectory).checks).toHaveLength(3);
  });
});
