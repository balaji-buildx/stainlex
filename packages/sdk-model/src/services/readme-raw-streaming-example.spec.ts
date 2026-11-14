import { DiagnosticSeverity } from '@stainlex/diagnostics';
import { describe, expect, it } from 'vitest';

import { buildInlineSdkModel } from './sdk-model-build.spec-support.js';

const accountsSpec = [
  'openapi: 3.0.3',
  'info: { title: Acme, version: 1.0.0 }',
  'paths:',
  '  /accounts/{account_id}:',
  '    get:',
  '      parameters: [{ name: account_id, in: path, required: true, schema: { type: string } }]',
  "      responses: { '200': { description: OK } }",
  '  /accounts:',
  '    post:',
  '      requestBody:',
  '        content:',
  '          application/json:',
  '            schema:',
  '              type: object',
  '              required: [name]',
  '              properties: { name: { type: string } }',
  "      responses: { '200': { description: OK } }",
  '',
].join('\n');

/** Writes a config whose `default` example and Python override are the given lines. */
function overrideConfig(overrideLines: readonly string[]): string {
  return [
    'organization: { name: acme, docs: https://docs.acme.example }',
    'environments: { production: https://api.acme.example }',
    'resources:',
    '  accounts:',
    '    methods:',
    '      retrieve: get /accounts/{account_id}',
    '      create: post /accounts',
    'readme:',
    '  example_requests:',
    '    default: { type: request, endpoint: post /accounts, params: { name: Jane } }',
    '    python:',
    ...overrideLines,
    'targets:',
    '  typescript: { package_name: acme }',
    '',
  ].join('\n');
}

describe('the Python raw_streaming_response README example (F22, F34)', () => {
  it("resolves to its own example, over default's keys, after the slots", async () => {
    const { model } = await buildInlineSdkModel(
      accountsSpec,
      overrideConfig([
        '      raw_streaming_response:',
        "        { endpoint: 'get /accounts/{account_id}', params: { account_id: acc_1 } }",
      ]),
    );

    expect(model.readmeExamples.map(({ name, methodName }) => [name, methodName])).toEqual([
      ['default', 'create'],
      ['raw_streaming_response', 'retrieve'],
    ]);
    expect(model.readmeExamples[1]?.params).toEqual({ account_id: 'acc_1' });
  });

  it('is left out when the override is not set', async () => {
    const { model } = await buildInlineSdkModel(accountsSpec, overrideConfig(['      {}']));

    expect(model.readmeExamples.map(({ name }) => name)).toEqual(['default']);
  });

  it('reports an endpoint that is no configured method at python.raw_streaming_response', async () => {
    const { model, diagnostics } = await buildInlineSdkModel(
      accountsSpec,
      overrideConfig(['      raw_streaming_response: { endpoint: get /nowhere }']),
    );

    expect(model.readmeExamples.map(({ name }) => name)).toEqual(['default']);
    expect(
      diagnostics.find(({ code }) => code === 'ReadmeExample/EndpointNotConfigured'),
    ).toMatchObject({
      severity: DiagnosticSeverity.error,
      location: {
        config: { keyPath: 'readme.example_requests.python.raw_streaming_response.endpoint' },
      },
    });
  });
});
