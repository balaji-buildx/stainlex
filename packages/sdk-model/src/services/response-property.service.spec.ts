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

/**
 * Writes a spec whose `get /accounts` and `get /cards` return the given response.
 *
 * @param response - the 200 response's lines below `responses:`, indented 8; empty for no body.
 * @param schemas - extra `components.schemas` lines, indented 4.
 */
function responseSpec(response: readonly string[], schemas: readonly string[] = []): string {
  const operation = (path: string): string[] => [
    `  ${path}:`,
    '    get:',
    '      responses:',
    "        '200':",
    '          description: OK',
    ...response,
  ];
  return [
    'openapi: 3.0.3',
    'info: { title: Acme, version: 1.0.0 }',
    'paths:',
    ...operation('/accounts'),
    ...operation('/cards'),
    ...(schemas.length === 0 ? [] : ['components:', '  schemas:', ...schemas]),
    '',
  ].join('\n');
}

/** The lines of a JSON 200 response with the given schema, written inline. */
function jsonResponse(schema: string): string[] {
  return ['          content:', '            application/json:', `              schema: ${schema}`];
}

/**
 * Writes a config with `accounts.retrieve`, an optional nested `cards.get` and README slots.
 *
 * @param docsProperty - `accounts.retrieve`'s `docs.response_property`, or `null`.
 * @param slots - the `readme.example_requests` lines, indented 4; empty for no `readme`.
 * @param nested - the `docs.response_property` of `accounts.cards.get`, or `null` for no sub-resource.
 * @param models - the `accounts.models` lines, indented 6, to declare the schemas the response uses.
 */
function caseConfig(
  docsProperty: string | null,
  slots: readonly string[] = [],
  nested: string | null = null,
  models: readonly string[] = [],
): string {
  const endpoint = (path: string): string => `'get ${path}'`;
  const docs = (property: string | null): string =>
    property === null ? '' : `, docs: { response_property: ${property} }`;
  return [
    'organization: { name: acme, docs: https://docs.acme.example }',
    'environments: { production: https://api.acme.example }',
    'resources:',
    '  accounts:',
    ...(models.length === 0 ? [] : ['    models:', ...models]),
    '    methods:',
    `      retrieve: { endpoint: ${endpoint('/accounts')}${docs(docsProperty)} }`,
    ...(nested === null
      ? []
      : [
          '    subresources:',
          '      cards:',
          '        methods:',
          `          get: { endpoint: ${endpoint('/cards')}${docs(nested)} }`,
        ]),
    ...(slots.length === 0 ? [] : ['readme:', '  example_requests:', ...slots]),
    'targets:',
    '  typescript: { package_name: acme }',
    '',
  ].join('\n');
}

/** The key paths of every `ReadmeExample/UnknownResponseProperty` finding, for a spec and config. */
async function listKeys(specYaml: string, configYaml: string): Promise<Array<string | null>> {
  const { diagnostics } = await buildInlineSdkModel(specYaml, configYaml);
  return diagnostics
    .filter(({ code }) => code === 'ReadmeExample/UnknownResponseProperty')
    .map(({ location }) => location.config?.keyPath ?? null);
}

const accountSchema = [
  '    Account:',
  '      type: object',
  '      properties: { id: { type: string }, label: { type: string } }',
];

const defaultSlot = "    default: { endpoint: 'get /accounts', params: {}";

describe('ResponsePropertyService: where it reports and what it accepts (F34)', () => {
  it('reports a property inherited from default once, at default, and drops it in every inheriting slot', async () => {
    const slotsConfig = caseConfig(null, [
      `${defaultSlot}, response_property: nope }`,
      "    headline: { endpoint: 'get /accounts' }",
      "    errors: { endpoint: 'get /accounts' }",
    ]);
    const { model } = await buildInlineSdkModel(
      responseSpec(jsonResponse("{ $ref: '#/components/schemas/Account' }"), accountSchema),
      slotsConfig,
    );

    expect(
      await listKeys(
        responseSpec(jsonResponse("{ $ref: '#/components/schemas/Account' }"), accountSchema),
        slotsConfig,
      ),
    ).toEqual(['readme.example_requests.default.response_property']);
    expect(model.readmeExamples.map(({ responseProperty }) => responseProperty)).toEqual([
      null,
      null,
      null,
    ]);
  });

  it.each([
    ['a union', "{ oneOf: [{ $ref: '#/components/schemas/Account' }, { type: object }] }"],
    ['an unknown response', '{}'],
    ['an object with additional properties', '{ type: object, additionalProperties: true }'],
  ])('%s accepts any property name', async (_name, schema) => {
    const spec = responseSpec(jsonResponse(schema), accountSchema);

    expect(await listKeys(spec, caseConfig('anything'))).toEqual([]);
  });

  it('lists the properties of every composed model, and reports one none of them has', async () => {
    const schemas = [
      '    Base:',
      '      type: object',
      '      properties: { id: { type: string } }',
      '    Account:',
      "      allOf: [{ $ref: '#/components/schemas/Base' }, { type: object, properties: { label: { type: string } } }]",
    ];
    const spec = responseSpec(jsonResponse("{ $ref: '#/components/schemas/Account' }"), schemas);

    expect(await listKeys(spec, caseConfig('id'))).toEqual([]);
    expect(await listKeys(spec, caseConfig('label'))).toEqual([]);
    expect(await listKeys(spec, caseConfig('nope'))).toEqual([
      'resources.accounts.methods.retrieve.docs.response_property',
    ]);
  });

  it("locates a sub-resource method's docs.response_property under its subresources key", async () => {
    const spec = responseSpec(
      jsonResponse("{ $ref: '#/components/schemas/Account' }"),
      accountSchema,
    );

    expect(await listKeys(spec, caseConfig('label', [], 'nope'))).toEqual([
      'resources.accounts.subresources.cards.methods.get.docs.response_property',
    ]);
  });

  it('a method with no JSON body has no property to name', async () => {
    expect(await listKeys(responseSpec([]), caseConfig('label'))).toEqual([
      'resources.accounts.methods.retrieve.docs.response_property',
    ]);
  });

  it('terminates on composed models that refer to each other', async () => {
    const schemas = [
      '    A:',
      "      allOf: [{ $ref: '#/components/schemas/B' }, { type: object, properties: { a: { type: string } } }]",
      '    B:',
      "      allOf: [{ $ref: '#/components/schemas/A' }, { type: object, properties: { b: { type: string } } }]",
    ];
    const spec = responseSpec(jsonResponse("{ $ref: '#/components/schemas/A' }"), schemas);

    expect(
      await listKeys(spec, caseConfig('nope', [], null, ['      a: A', '      b: B'])),
    ).toEqual(['resources.accounts.methods.retrieve.docs.response_property']);
  });
});
