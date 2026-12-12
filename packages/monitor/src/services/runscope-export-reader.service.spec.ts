import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { ImportFileInvalidException } from '../exceptions/import-file-invalid.exception.js';
import type { IRunscopeImportSource } from '../interfaces/i-runscope-import-source.js';
import { RunscopeExportReaderService } from './runscope-export-reader.service.js';

const here = dirname(fileURLToPath(import.meta.url));
const checkoutTests = join(
  here,
  '..',
  '..',
  '..',
  '..',
  'test',
  'fixtures',
  'runscope',
  'checkout-bucket',
  'tests.json',
);

/** A test export as the example gist writes it (raw 10 section 1.4). */
const gistExport = {
  name: 'Get a deck',
  version: 1,
  exported_at: 1796947200,
  description: 'Draws a card.',
  trigger_url: 'https://api.runscope.com/radar/00000000-0000-4000-8000-000000000001/trigger',
  steps: [
    {
      step_type: 'request',
      method: 'GET',
      url: '{{baseUrl}}/deck',
      note: '',
      body: '',
      form: {},
      args: {},
      auth: {},
      headers: {},
      fragment: '',
      variables: [{ source: 'response_json', property: 'deck_id', name: 'currentDeckId' }],
      assertions: [{ source: 'response_status', comparison: 'equal', property: '', value: '200' }],
      scripts: [{ value: 'log(1);' }],
    },
  ],
};

/** The smallest Postman v2.1 collection, which is not a Runscope shape. */
const postmanCollection = {
  info: {
    name: 'A collection',
    schema: 'https://schema.getpostman.com/json/collection/v2.1.0/collection.json',
  },
  item: [{ name: 'ping', request: { method: 'GET', url: 'https://example.invalid/ping' } }],
};

describe('RunscopeExportReaderService', () => {
  let directory: string;
  const reader = new RunscopeExportReaderService();

  beforeEach(() => {
    directory = mkdtempSync(join(tmpdir(), 'stainlex-runscope-'));
  });

  afterEach(() => {
    rmSync(directory, { recursive: true, force: true });
  });

  /**
   * @param name - the file name.
   * @param document - the JSON to write.
   * @returns the file's path.
   */
  const writeJson = (name: string, document: object): string => {
    const path = join(directory, name);
    writeFileSync(path, JSON.stringify(document), 'utf8');
    return path;
  };

  it('reads the gist-shaped test export', () => {
    const source = reader.read([writeJson('deck.json', gistExport)]);
    expect(source.tests).toEqual([gistExport]);
    expect(source.environments).toEqual([]);
    expect(source.unknownFields).toEqual([]);
  });

  it('reads an array of test exports as a bucket', () => {
    const source = reader.read([checkoutTests]);
    expect(source.tests.length).toBeGreaterThan(0);
    expect(source.tests.every((test) => test.steps.length > 0)).toBe(true);
    const environment = writeJson('env.json', { id: 'env-1', initial_variables: { baseUrl: 'x' } });
    expect(reader.read([environment]).environments).toHaveLength(1);
  });

  it('reads a schedules file as schedules of every test, keeping an unknown key', () => {
    const path = writeJson('schedules.json', [
      { environment_id: 'env-1', interval: '1h' },
      { cron: '0 * * * *', paused: true },
    ]);
    const source = reader.read([path]);
    expect(source.schedules).toEqual([
      { schedule: { environment_id: 'env-1', interval: '1h' }, test: null },
      { schedule: { cron: '0 * * * *', paused: true }, test: null },
    ]);
    expect(source.tests).toEqual([]);
    expect(source.unknownFields).toEqual([{ source: path, pointer: '/1/paused' }]);
  });

  it('keeps an unknown step field for the report', () => {
    const withExtra = {
      ...gistExport,
      steps: [{ ...gistExport.steps[0], retries: 3 }],
    };
    const path = writeJson('extra.json', withExtra);
    const source = reader.read([path]);
    expect(source.unknownFields).toEqual([{ source: path, pointer: '/steps/0/retries' }]);
    expect(source.tests[0]?.steps[0]).toHaveProperty('retries', 3);
  });

  it('keeps an unknown environment field for the report', () => {
    const path = writeJson('env-extra.json', {
      initial_variables: { baseUrl: 'x' },
      emails: { notify_on: 'failures', digest: true },
      script_library: ['lib'],
    });
    const source = reader.read([path]);
    expect(source.unknownFields).toEqual([{ source: path, pointer: '/emails/digest' }]);
  });

  /**
   * The shapes a real 2019 Runscope bucket export uses (F48 import hardening, 2026-12-12), hand-written: a string
   * `version`, a `null` description, a valueless assertion with `value: null`, and string scripts.
   */
  const realShapedExport = {
    name: 'Get a deck',
    version: '1.0',
    exported_at: 1575567199,
    description: null,
    trigger_url: 'https://api.runscope.com/radar/00000000-0000-4000-8000-000000000001/trigger',
    steps: [
      {
        step_type: 'request',
        method: 'GET',
        url: '{{baseUrl}}/deck',
        assertions: [
          { source: 'response_json', comparison: 'is_a_number', property: 'Id', value: null },
          { source: 'response_json', comparison: 'empty', property: 'Items', value: null },
        ],
        scripts: ['variables.set("id", JSON.parse(response.body).Id);'],
        before_scripts: ['log(1);', { value: 'log(2);' }],
      },
    ],
  };

  it('reads a real-shaped export: string version, null description and value, string scripts', () => {
    const path = writeJson('real.json', [realShapedExport]);
    const source = reader.read([path]);
    expect(source.tests).toEqual([realShapedExport]);
    expect(source.unknownFields).toEqual([]);
  });

  it('reads the shapes public exports add, and reports no unknown key that holds nothing', () => {
    const publicShaped = {
      ...realShapedExport,
      steps: [
        {
          step_type: 'request',
          method: 'GET',
          url: '{{baseUrl}}/Users',
          headers: { Authorization: '{{auth}}', Accept: ['application/json'] },
          variables: [{ source: 'response_json', property: '', name: null }],
          multipart_form: null,
          args: null,
          binary_body: null,
          graphql_body: {},
          data: '',
          trace: [],
        },
      ],
    };
    const path = writeJson('public.json', publicShaped);
    const source = reader.read([path]);
    expect(source.tests).toEqual([publicShaped]);
    expect(source.unknownFields).toEqual([]);
  });

  it('still reads a numeric version and object-form scripts', () => {
    const source = reader.read([writeJson('deck.json', { ...gistExport, version: 1 })]);
    expect(source.tests[0]?.steps[0]?.scripts).toEqual([{ value: 'log(1);' }]);
  });

  it('raises ImportFileInvalid for a Postman collection', () => {
    const path = writeJson('postman.json', postmanCollection);
    const attempt = (): IRunscopeImportSource => reader.read([path]);
    expect(attempt).toThrow(ImportFileInvalidException);
    expect(attempt).toThrow(path);
    expect(() => reader.read([writeJson('bad-step.json', [{ name: 'x', steps: [{}] }])])).toThrow(
      /\/0\/steps\/0/,
    );
  });
});
