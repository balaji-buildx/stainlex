import { DiagnosticSeverity } from '@stainlex/diagnostics';
import { describe, expect, it } from 'vitest';

import { buildInlineSdkModel } from './sdk-model-build.spec-support.js';

/** A spec whose `get /accounts/{account_id}` returns an `Account` with `id` and `label`. */
const spec = [
  'openapi: 3.0.3',
  'info: { title: Acme, version: 1.0.0 }',
  'paths:',
  '  /accounts/{account_id}:',
  '    get:',
  '      parameters: [{ name: account_id, in: path, required: true, schema: { type: string } }]',
  '      responses:',
  "        '200':",
  '          description: OK',
  '          content:',
  '            application/json:',
  "              schema: { $ref: '#/components/schemas/Account' }",
  'components:',
  '  schemas:',
  '    Account:',
  '      type: object',
  '      properties: { id: { type: string }, label: { type: string } }',
  '',
].join('\n');

/**
 * Writes a config with one method and a `default` README slot.
 *
 * @param docsProperty - the method's `docs.response_property` value as YAML, or `null` for none.
 * @param slotProperty - the slot's `response_property` value as YAML, or `null` for none.
 */
function config(docsProperty: string | null, slotProperty: string | null): string {
  const method =
    docsProperty === null
      ? '      retrieve: get /accounts/{account_id}'
      : `      retrieve: { endpoint: 'get /accounts/{account_id}', docs: { response_property: ${docsProperty} } }`;
  const slot = slotProperty === null ? '' : `, response_property: ${slotProperty}`;
  return [
    'organization: { name: acme, docs: https://docs.acme.example }',
    'environments: { production: https://api.acme.example }',
    'resources:',
    '  accounts:',
    '    methods:',
    method,
    'readme:',
    '  example_requests:',
    `    default: { endpoint: 'get /accounts/{account_id}', params: { account_id: a1 }${slot} }`,
    'targets:',
    '  typescript: { package_name: acme }',
    '',
  ].join('\n');
}

/** Every `ReadmeExample/UnknownResponseProperty` finding as severity and config key. */
async function listFindings(configYaml: string): Promise<Array<[string, string | null]>> {
  const { diagnostics } = await buildInlineSdkModel(spec, configYaml);
  return diagnostics
    .filter(({ code }) => code === 'ReadmeExample/UnknownResponseProperty')
    .map(({ severity, location }) => [severity, location.config?.keyPath ?? null]);
}

describe('ResponsePropertyService (F34)', () => {
  it('raises one Note at the key of a docs.response_property the response lacks', async () => {
    expect(await listFindings(config('nope', null))).toEqual([
      [DiagnosticSeverity.note, 'resources.accounts.methods.retrieve.docs.response_property'],
    ]);
  });

  it('honours docs.response_property: it is never reported as not yet honoured', async () => {
    const { diagnostics } = await buildInlineSdkModel(spec, config('label', null));

    expect(diagnostics.filter(({ code }) => code === 'Config/NotYetHonoured')).toEqual([]);
  });

  it('raises nothing for a property the response has, nor for false', async () => {
    expect(await listFindings(config('label', null))).toEqual([]);
    expect(await listFindings(config('false', null))).toEqual([]);
  });

  it('raises one Note at a README slot response_property the response lacks, and logs the whole response', async () => {
    const slotConfig = config(null, 'nope');
    const { model } = await buildInlineSdkModel(spec, slotConfig);

    expect(await listFindings(slotConfig)).toEqual([
      [DiagnosticSeverity.note, 'readme.example_requests.default.response_property'],
    ]);
    expect(model.readmeExamples.map(({ responseProperty }) => responseProperty)).toEqual([null]);
  });

  it('a slot with no response_property falls back to its method docs.response_property', async () => {
    const { model } = await buildInlineSdkModel(spec, config('label', null));

    expect(model.readmeExamples.map(({ responseProperty }) => responseProperty)).toEqual(['label']);
  });

  it('a slot response_property wins over the method docs.response_property', async () => {
    const { model } = await buildInlineSdkModel(spec, config('label', 'id'));

    expect(model.readmeExamples.map(({ responseProperty }) => responseProperty)).toEqual(['id']);
  });

  it('a method docs.response_property of false logs the whole response', async () => {
    const { model } = await buildInlineSdkModel(spec, config('false', null));

    expect(model.readmeExamples.map(({ responseProperty }) => responseProperty)).toEqual([null]);
  });
});
