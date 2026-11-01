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
});
