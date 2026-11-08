import { DiagnosticSeverity, type IDiagnostic } from '@stainlex/diagnostics';
import { describe, expect, it } from 'vitest';

import type { IMethodModel } from '../interfaces/i-method-model.js';
import type { ISdkModel } from '../interfaces/i-sdk-model.js';
import { buildInlineSdkModel, type IInlineBuild } from './sdk-model-build.spec-support.js';

/** A health check the client reads itself, and a card list, read and export. */
const specYaml = [
  'openapi: 3.0.3',
  'info: { title: Cards, version: 1.0.0 }',
  'paths:',
  '  /health:',
  '    get:',
  "      responses: { '204': { description: ok } }",
  '  /cards:',
  '    get:',
  "      responses: { '204': { description: ok } }",
  '  /cards/{card_id}:',
  '    get:',
  '      parameters:',
  '        - { name: card_id, in: path, required: true, schema: { type: string } }',
  "      responses: { '204': { description: ok } }",
  '  /cards/export:',
  '    post:',
  "      responses: { '204': { description: ok } }",
  '',
].join('\n');

/** The F12 findings these tests are about. */
const requestDefaultCodes = ['Config/InvalidDuration', 'Config/NotYetHonoured'];

/**
 * Builds the SDK model of a config with the `client_settings` and `cards` method lines given.
 *
 * @param clientSettingsLines - the `client_settings` entries, each indented two spaces.
 * @param cardMethodLines - the `cards` method entries, each indented six spaces.
 * @returns the model and every finding.
 */
function buildConfig(
  clientSettingsLines: readonly string[],
  cardMethodLines: readonly string[] = ['      list: get /cards'],
): Promise<IInlineBuild> {
  const configYaml = [
    'organization: { name: acme }',
    'environments: { production: https://api.acme.example }',
    ...(clientSettingsLines.length === 0 ? [] : ['client_settings:', ...clientSettingsLines]),
    'targets:',
    '  typescript: { package_name: acme }',
    'resources:',
    '  cards:',
    '    methods:',
    ...cardMethodLines,
    '',
  ].join('\n');
  return buildInlineSdkModel(specYaml, configYaml);
}

/** Lists the F12 findings as code, severity, key path, line and column. */
function summariseFindings(
  diagnostics: readonly IDiagnostic[],
): Array<[string, DiagnosticSeverity, string | undefined, number | undefined, number | undefined]> {
  return diagnostics
    .filter(({ code }) => requestDefaultCodes.includes(code))
    .map(({ code, severity, location }) => [
      code,
      severity,
      location.config?.keyPath,
      location.config?.line,
      location.config?.column,
    ]);
}

/** Finds a method of the `cards` resource by name. */
function findCardMethod(model: ISdkModel, name: string): IMethodModel {
  const method = model.resources
    .find((resource) => resource.name === 'cards')
    ?.methods.find((candidate) => candidate.name === name);
  if (method === undefined) {
    throw new Error(`no method cards.${name}`);
  }
  return method;
}

describe('client retry and timeout values (F12 contract 1, M2a task 28)', () => {
  it('PT10M is a timeoutMs of 600000', async () => {
    const { model, diagnostics } = await buildConfig(['  default_timeout: PT10M']);

    expect(model.client.timeoutMs).toBe(600_000);
    expect(summariseFindings(diagnostics)).toEqual([]);
  });

  it('a timeout of 90000 milliseconds is 90000', async () => {
    const { model } = await buildConfig(['  default_timeout: 90000']);

    expect(model.client.timeoutMs).toBe(90_000);
  });

  it('default_retries {4, 1, 20} fill the three slots', async () => {
    const { model } = await buildConfig([
      '  default_retries:',
      '    max_retries: 4',
      '    initial_delay_seconds: 1',
      '    max_delay_seconds: 20',
    ]);

    expect(model.client.retryPolicy).toEqual({
      maxRetries: 4,
      initialDelayMs: 1000,
      maxDelayMs: 20_000,
    });
  });

  it('a partial default_retries keeps the other defaults', async () => {
    const { model } = await buildConfig(['  default_retries: { initial_delay_seconds: 0.25 }']);

    expect(model.client.retryPolicy).toEqual({
      maxRetries: 2,
      initialDelayMs: 250,
      maxDelayMs: 8000,
    });
  });

  it("'soon' is Config/InvalidDuration at its line, and the timeout stays 60000", async () => {
    const { model, diagnostics } = await buildConfig(['  default_timeout: soon']);

    expect(summariseFindings(diagnostics)).toEqual([
      ['Config/InvalidDuration', DiagnosticSeverity.error, 'client_settings.default_timeout', 4, 3],
    ]);
    expect(model.client.timeoutMs).toBe(60_000);
  });

  it('a negative timeout is Config/InvalidDuration', async () => {
    const { diagnostics } = await buildConfig(['  default_timeout: -1']);

    expect(summariseFindings(diagnostics).map(([code]) => code)).toEqual([
      'Config/InvalidDuration',
    ]);
  });
});

describe('method request defaults (F12 contract 2, M2-Q45, N8, M2a task 28)', () => {
  it("a method's timeout and max_retries are its requestDefaults; a method without any has none", async () => {
    const { model, diagnostics } = await buildConfig(
      [],
      [
        '      list: get /cards',
        '      export:',
        '        endpoint: post /cards/export',
        '        default_request_options: { timeout: PT2S, max_retries: 0 }',
      ],
    );

    expect(findCardMethod(model, 'export').requestDefaults).toEqual({
      timeoutMs: 2000,
      maxRetries: 0,
    });
    expect(findCardMethod(model, 'list').requestDefaults).toBeNull();
    expect(summariseFindings(diagnostics)).toEqual([]);
  });

  it('timeout null raises NotYetHonoured, and no default is kept', async () => {
    const { model, diagnostics } = await buildConfig(
      [],
      [
        '      export:',
        '        endpoint: post /cards/export',
        '        default_request_options: { timeout: null }',
      ],
    );

    expect(summariseFindings(diagnostics)).toEqual([
      [
        'Config/NotYetHonoured',
        DiagnosticSeverity.error,
        'resources.cards.methods.export.default_request_options.timeout',
        10,
        36,
      ],
    ]);
    expect(findCardMethod(model, 'export').requestDefaults).toBeNull();
  });

  it("a method's P1Y is Config/InvalidDuration at its key, and its max_retries still applies", async () => {
    const { model, diagnostics } = await buildConfig(
      [],
      [
        '      export:',
        '        endpoint: post /cards/export',
        '        default_request_options:',
        '          timeout: P1Y',
        '          max_retries: 1',
      ],
    );

    expect(summariseFindings(diagnostics)).toEqual([
      [
        'Config/InvalidDuration',
        DiagnosticSeverity.error,
        'resources.cards.methods.export.default_request_options.timeout',
        11,
        11,
      ],
    ]);
    expect(findCardMethod(model, 'export').requestDefaults).toEqual({
      timeoutMs: null,
      maxRetries: 1,
    });
  });

  it("an alias carries its target's request defaults, and its own default_request_options is Config/NotYetHonoured", async () => {
    const { model, diagnostics } = await buildConfig(
      [],
      [
        '      export:',
        '        endpoint: post /cards/export',
        '        default_request_options: { timeout: 2000 }',
        '      download:',
        '        type: alias',
        '        to: export',
        '        default_request_options: { timeout: 5000 }',
      ],
    );

    expect(findCardMethod(model, 'download').requestDefaults).toEqual({
      timeoutMs: 2000,
      maxRetries: null,
    });
    expect(summariseFindings(diagnostics).map(([code, , keyPath]) => [code, keyPath])).toEqual([
      ['Config/NotYetHonoured', 'resources.cards.methods.download.default_request_options'],
    ]);
  });

  it('a $client method reads its request defaults too', async () => {
    const configYaml = [
      'organization: { name: acme }',
      'environments: { production: https://api.acme.example }',
      'targets:',
      '  typescript: { package_name: acme }',
      'resources:',
      '  $client:',
      '    methods:',
      '      health:',
      '        endpoint: get /health',
      '        default_request_options: { max_retries: 5 }',
      '  cards:',
      '    methods:',
      '      list: get /cards',
      '',
    ].join('\n');
    const { model } = await buildInlineSdkModel(specYaml, configYaml);

    expect(model.client.methods.find(({ name }) => name === 'health')?.requestDefaults).toEqual({
      timeoutMs: null,
      maxRetries: 5,
    });
  });
});

describe('the idempotency header (F12 contract 7, M2a task 29)', () => {
  it('idempotency.header Idempotency-Key is the client idempotencyHeader, with no finding', async () => {
    const { model, diagnostics } = await buildConfig([
      '  idempotency: { header: Idempotency-Key }',
    ]);

    expect(model.client.idempotencyHeader).toBe('Idempotency-Key');
    expect(summariseFindings(diagnostics)).toEqual([]);
  });

  it('a config without idempotency.header has an idempotencyHeader of null', async () => {
    const { model: unset } = await buildConfig([]);
    const { model: empty } = await buildConfig(['  idempotency: {}']);

    expect(unset.client.idempotencyHeader).toBeNull();
    expect(empty.client.idempotencyHeader).toBeNull();
  });
});
