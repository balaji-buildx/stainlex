import { describe, expect, it } from 'vitest';

import { TypeReferenceKind } from '../enums/type-reference-kind.enum.js';
import type { IMethodModel } from '../interfaces/i-method-model.js';
import { buildInlineSdkModel, type IInlineBuild } from './sdk-model-build.spec-support.js';

/** A spec whose responses come wrapped in envelopes of several shapes. */
const specYaml = [
  'openapi: 3.0.3',
  'info: { title: Envelope API, version: 1.0.0 }',
  'paths:',
  '  /accounts/{id}:',
  '    get:',
  '      parameters:',
  '        - { name: id, in: path, required: true, schema: { type: string } }',
  '      responses:',
  "        '200':",
  '          description: The account, in an envelope.',
  '          content:',
  '            application/json:',
  '              schema:',
  '                type: object',
  '                required: [data]',
  '                properties:',
  "                  data: { $ref: '#/components/schemas/Account' }",
  '  /accounts:',
  '    get:',
  '      responses:',
  "        '200':",
  '          description: A page of accounts, with paging beside it.',
  '          content:',
  '            application/json:',
  '              schema:',
  '                type: object',
  '                properties:',
  '                  data:',
  '                    type: array',
  "                    items: { $ref: '#/components/schemas/Account' }",
  '                  has_more: { type: boolean }',
  '  /accounts/both:',
  '    get:',
  '      responses:',
  "        '200':",
  '          description: Two properties that both match.',
  '          content:',
  '            application/json:',
  '              schema:',
  '                type: object',
  '                properties:',
  "                  data: { $ref: '#/components/schemas/Account' }",
  "                  result: { $ref: '#/components/schemas/Account' }",
  '  /accounts/composed:',
  '    get:',
  '      responses:',
  "        '200':",
  '          description: An envelope composed with allOf, with no properties of its own.',
  '          content:',
  '            application/json:',
  '              schema:',
  '                allOf:',
  '                  - type: object',
  '                    required: [data]',
  '                    properties:',
  "                      data: { $ref: '#/components/schemas/Account' }",
  '  /accounts/names:',
  '    get:',
  '      responses:',
  "        '200':",
  '          description: An array, which has no properties to unwrap.',
  '          content:',
  '            application/json:',
  '              schema: { type: array, items: { type: string } }',
  'components:',
  '  schemas:',
  '    Account:',
  '      type: object',
  '      properties:',
  '        id: { type: string }',
].join('\n');

/**
 * Builds the envelope spec against a config.
 *
 * @param settingsLines - the lines under `settings:`, indented two spaces; none for no settings.
 * @param methodLines - the lines under `resources.accounts.methods:`, indented six spaces.
 * @returns the model and every finding.
 */
function buildWith(
  settingsLines: readonly string[],
  methodLines: readonly string[],
): Promise<IInlineBuild> {
  const config = [
    'organization: { name: acme }',
    'environments: { production: https://api.acme.example }',
    'targets:',
    '  typescript: { package_name: acme }',
    ...(settingsLines.length === 0 ? [] : ['settings:', ...settingsLines]),
    'resources:',
    '  accounts:',
    '    models: { account: Account }',
    '    methods:',
    ...methodLines,
  ];
  return buildInlineSdkModel(specYaml, `${config.join('\n')}\n`);
}

/** Finds a method of `accounts` by name. */
function findMethod(build: IInlineBuild, name: string): IMethodModel {
  const method = build.model.resources[0]?.methods.find((candidate) => candidate.name === name);
  if (method === undefined) {
    throw new Error(`accounts.${name} was not built`);
  }
  return method;
}

/** Lists the envelope findings, with the key each is located at. */
function listEnvelopeFindings(build: IInlineBuild): Array<[string, string, string | undefined]> {
  return build.diagnostics
    .filter(({ code }) => code.includes('Envelope'))
    .map(({ code, severity, location }) => [code, severity, location.config?.keyPath]);
}

describe('ResponseEnvelopeService', () => {
  it('f6-acceptance-5: unwrap_response_fields [data] makes retrieve return Account', async () => {
    const build = await buildWith(
      ['  unwrap_response_fields: [data]'],
      ['      retrieve: get /accounts/{id}'],
    );

    const retrieve = findMethod(build, 'retrieve');
    expect(retrieve.responseEnvelopeProperty).toBe('data');
    expect(retrieve.responseType).toEqual({
      kind: TypeReferenceKind.model,
      name: 'Account',
      isNullable: false,
      isEmptyObject: false,
    });
    expect(retrieve.responseTypeName).toBeNull();
    expect(listEnvelopeFindings(build)).toEqual([]);
  });

  it('unwrap_response false keeps the envelope', async () => {
    const build = await buildWith(
      ['  unwrap_response_fields: [data]'],
      ['      retrieve: { endpoint: "get /accounts/{id}", unwrap_response: false }'],
    );

    const retrieve = findMethod(build, 'retrieve');
    expect(retrieve.responseEnvelopeProperty).toBeNull();
    expect(retrieve.responseType?.kind).toBe(TypeReferenceKind.object);
    expect(retrieve.responseTypeName).toBe('AccountRetrieveResponse');
  });

  it('leaves an envelope with other properties alone unless unwrap_multiproperty_response_fields is true', async () => {
    const methods = ['      list: get /accounts'];
    const single = await buildWith(['  unwrap_response_fields: [data]'], methods);
    const multiple = await buildWith(
      ['  unwrap_response_fields: [data]', '  unwrap_multiproperty_response_fields: true'],
      methods,
    );

    expect(findMethod(single, 'list').responseEnvelopeProperty).toBeNull();
    expect(findMethod(multiple, 'list').responseEnvelopeProperty).toBe('data');
    expect(findMethod(multiple, 'list').responseType?.kind).toBe(TypeReferenceKind.array);
    expect(findMethod(multiple, 'list').responseTypeName).toBe('AccountListResponse');
  });

  it('unwrap_response names the property even beside others, and with no settings', async () => {
    const build = await buildWith(
      [],
      ['      list: { endpoint: get /accounts, unwrap_response: data }'],
    );

    expect(findMethod(build, 'list').responseEnvelopeProperty).toBe('data');
  });

  it('two matching properties are Method/AmbiguousEnvelopeUnwrap and keep the envelope', async () => {
    const build = await buildWith(
      ['  unwrap_response_fields: [data, result]', '  unwrap_multiproperty_response_fields: true'],
      ['      both: get /accounts/both'],
    );

    expect(findMethod(build, 'both').responseEnvelopeProperty).toBeNull();
    expect(listEnvelopeFindings(build)).toEqual([
      ['Method/AmbiguousEnvelopeUnwrap', 'warning', 'resources.accounts.methods.both'],
    ]);
  });

  it('an unwrap_response the response lacks is Method/MissingEnvelopeUnwrap and keeps the envelope', async () => {
    const build = await buildWith(
      [],
      ['      retrieve: { endpoint: "get /accounts/{id}", unwrap_response: items }'],
    );

    expect(findMethod(build, 'retrieve').responseEnvelopeProperty).toBeNull();
    expect(listEnvelopeFindings(build)).toEqual([
      [
        'Method/MissingEnvelopeUnwrap',
        'warning',
        'resources.accounts.methods.retrieve.unwrap_response',
      ],
    ]);
  });

  it('unwrap_response on a response that is not an object is Response/TypeNotObjectForEnvelope', async () => {
    const build = await buildWith(
      ['  unwrap_response_fields: [data]'],
      [
        '      names: { endpoint: get /accounts/names, unwrap_response: data }',
        '      plain_names: get /accounts/names',
      ],
    );

    expect(findMethod(build, 'names').responseType?.kind).toBe(TypeReferenceKind.array);
    expect(findMethod(build, 'plain_names').responseEnvelopeProperty).toBeNull();
    expect(listEnvelopeFindings(build)).toEqual([
      [
        'Response/TypeNotObjectForEnvelope',
        'error',
        'resources.accounts.methods.names.unwrap_response',
      ],
    ]);
  });

  it('unwrap_response true is Config/NotYetHonoured, and the settings apply', async () => {
    const build = await buildWith(
      ['  unwrap_response_fields: [data]'],
      ['      retrieve: { endpoint: "get /accounts/{id}", unwrap_response: true }'],
    );

    expect(findMethod(build, 'retrieve').responseEnvelopeProperty).toBe('data');
    expect(
      build.diagnostics
        .filter(({ code }) => code === 'Config/NotYetHonoured')
        .map(({ severity, location }) => [severity, location.config?.keyPath]),
    ).toEqual([['error', 'resources.accounts.methods.retrieve.unwrap_response']]);
  });

  it('a repeated unwrap_response_fields entry is read once, so it is not ambiguous', async () => {
    const build = await buildWith(
      ['  unwrap_response_fields: [data, data]'],
      ['      retrieve: get /accounts/{id}'],
    );

    expect(findMethod(build, 'retrieve').responseEnvelopeProperty).toBe('data');
    expect(listEnvelopeFindings(build)).toEqual([]);
  });

  it('an envelope with other properties is not checked for ambiguity unless multiproperty unwrapping is on', async () => {
    const build = await buildWith(
      ['  unwrap_response_fields: [data, result]'],
      ['      both: get /accounts/both'],
    );

    expect(findMethod(build, 'both').responseEnvelopeProperty).toBeNull();
    expect(listEnvelopeFindings(build)).toEqual([]);
  });

  it('an allOf envelope is an object: its composed property unwraps, by name or from the settings', async () => {
    const named = await buildWith(
      [],
      ['      composed: { endpoint: get /accounts/composed, unwrap_response: data }'],
    );
    const listed = await buildWith(
      ['  unwrap_response_fields: [data]'],
      ['      composed: get /accounts/composed'],
    );

    for (const build of [named, listed]) {
      expect(findMethod(build, 'composed').responseEnvelopeProperty).toBe('data');
      expect(findMethod(build, 'composed').responseType).toEqual({
        kind: TypeReferenceKind.model,
        name: 'Account',
        isNullable: false,
        isEmptyObject: false,
      });
      expect(listEnvelopeFindings(build)).toEqual([]);
    }
  });

  it('records whether the unwrapped property is required', async () => {
    const build = await buildWith(
      ['  unwrap_response_fields: [data]', '  unwrap_multiproperty_response_fields: true'],
      ['      retrieve: get /accounts/{id}', '      list: get /accounts'],
    );

    expect(findMethod(build, 'retrieve').isResponseEnvelopePropertyRequired).toBe(true);
    expect(findMethod(build, 'list').isResponseEnvelopePropertyRequired).toBe(false);
  });

  it('an alias unwraps exactly as its target, and its own unwrap_response is not honoured', async () => {
    const build = await buildWith(
      ['  unwrap_response_fields: [data]'],
      [
        '      get: { type: alias, to: retrieve, unwrap_response: false }',
        '      retrieve: get /accounts/{id}',
      ],
    );

    expect(findMethod(build, 'get').responseEnvelopeProperty).toBe('data');
    expect(findMethod(build, 'get').responseType).toEqual(
      findMethod(build, 'retrieve').responseType,
    );
    expect(
      build.diagnostics
        .filter(({ code }) => code === 'Config/NotYetHonoured')
        .map(({ location }) => location.config?.keyPath),
    ).toEqual(['resources.accounts.methods.get.unwrap_response']);
  });

  it('every key an alias takes from its target is reported on the alias: endpoint as Config/KeyNotApplicable, the rest as Config/NotYetHonoured', async () => {
    const build = await buildWith(
      [],
      [
        '      get:',
        '        type: alias',
        '        to: retrieve',
        '        endpoint: get /accounts',
        '        positional_params: [id]',
        '        unwrap_response: data',
        '        body_param_name: items',
        '      retrieve: get /accounts/{id}',
      ],
    );

    expect(
      build.diagnostics
        .filter(({ code }) => ['Config/NotYetHonoured', 'Config/KeyNotApplicable'].includes(code))
        .map(({ code, location }) => [code, location.config?.keyPath]),
    ).toEqual([
      ['Config/KeyNotApplicable', 'resources.accounts.methods.get.endpoint'],
      ['Config/NotYetHonoured', 'resources.accounts.methods.get.positional_params'],
      ['Config/NotYetHonoured', 'resources.accounts.methods.get.unwrap_response'],
      ['Config/NotYetHonoured', 'resources.accounts.methods.get.body_param_name'],
    ]);
  });
});
