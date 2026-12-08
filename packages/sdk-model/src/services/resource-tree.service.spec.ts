import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import {
  DiagnosticSeverity,
  type IDiagnostic,
  PipelineStoppedException,
} from '@stainlex/diagnostics';
import { describe, expect, it } from 'vitest';

import type { IMethodModel } from '../interfaces/i-method-model.js';
import type { IResourceModel } from '../interfaces/i-resource-model.js';
import { buildInlineSdkModel, type IInlineBuild } from './sdk-model-build.spec-support.js';

const fixtureDirectory = new URL(
  '../../../../test/fixtures/sdk-model/resource-tree/',
  import.meta.url,
);
const specYaml = readFileSync(fileURLToPath(new URL('openapi.yml', fixtureDirectory)), 'utf8');
const fixtureConfig = readFileSync(
  fileURLToPath(new URL('stainless.yml', fixtureDirectory)),
  'utf8',
);

/** The config head every variant shares: no resources yet. */
const configHead = [
  'organization: { name: acme }',
  'environments: { production: https://api.acme.example }',
  'targets:',
  '  typescript: { package_name: acme }',
  'resources:',
].join('\n');

/**
 * Builds the fixture spec against a config with the given `resources` block.
 *
 * @param resourceLines - the lines under `resources:`, indented two spaces.
 * @returns the model and every finding.
 */
function buildWithResources(resourceLines: readonly string[]): Promise<IInlineBuild> {
  return buildInlineSdkModel(specYaml, `${configHead}\n${resourceLines.join('\n')}\n`);
}

/** The findings every variant may raise that these tests are not about. */
const backgroundCodes = ['Endpoint/NotConfigured', 'Config/DefaultApplied'];

/** Lists the findings that are not background notes. */
function listTreeFindings(diagnostics: readonly IDiagnostic[]): IDiagnostic[] {
  return diagnostics.filter(({ code }) => !backgroundCodes.includes(code));
}

/** Lists the codes of the findings that are not background notes. */
function listCodes(diagnostics: readonly IDiagnostic[]): string[] {
  return listTreeFindings(diagnostics).map(({ code }) => code);
}

/** Finds a resource by name among siblings. */
function findResource(resources: readonly IResourceModel[], name: string): IResourceModel {
  const resource = resources.find((candidate) => candidate.name === name);
  if (resource === undefined) {
    throw new Error(`no resource ${name}`);
  }
  return resource;
}

/** Finds a method by name. */
function findMethod(methods: readonly IMethodModel[], name: string): IMethodModel {
  const method = methods.find((candidate) => candidate.name === name);
  if (method === undefined) {
    throw new Error(`no method ${name}`);
  }
  return method;
}

describe('ResourceTreeService', () => {
  it('builds the fixture tree: $client methods on the client, a sub-resource, an alias, inclusion and deprecation', async () => {
    const { model, diagnostics } = await buildInlineSdkModel(specYaml, fixtureConfig);
    const accounts = findResource(model.resources, 'accounts');

    expect(listCodes(diagnostics)).toEqual([]);
    expect(model.resources.map(({ name }) => name)).toEqual(['accounts']);
    expect(model.client.methods.map(({ name, path }) => [name, path])).toEqual([
      ['health', '/health'],
    ]);
    expect(accounts.description).toBe('Accounts hold money.');
    expect(accounts.deprecation).toEqual({ defaultMessage: 'Use wallets instead.', byTarget: [] });
    expect(accounts.isCustom).toBe(false);
    expect(accounts.methods.map(({ name }) => name)).toEqual([
      'create',
      'create_v2',
      'retrieve',
      'legacy',
      'internal',
    ]);
    expect(
      accounts.subresources.map(({ name, methods }) => [name, methods.map((m) => m.path)]),
    ).toEqual([['cards', ['/accounts/cards/{card_id}']]]);
    expect(findMethod(accounts.methods, 'legacy')).toMatchObject({
      excludedTargets: ['go'],
      deprecation: {
        defaultMessage: 'Gone soon.',
        byTarget: [{ target: 'typescript', message: 'Use retrieve instead.' }],
      },
      isDocumented: true,
    });
    expect(model.configuredEndpointCount).toBe(6);
  });

  it('f6-acceptance-3: create aliased to create_v2 calls the same endpoint with the same types', async () => {
    const { model } = await buildInlineSdkModel(specYaml, fixtureConfig);
    const accounts = findResource(model.resources, 'accounts');
    const create = findMethod(accounts.methods, 'create');
    const createV2 = findMethod(accounts.methods, 'create_v2');

    expect(create.aliasOf).toBe('create_v2');
    expect(createV2.aliasOf).toBeNull();
    expect({
      ...create,
      name: createV2.name,
      aliasOf: null,
      configKeyPath: createV2.configKeyPath,
    }).toEqual(createV2);
    expect(create.paramsTypeName).toBe('AccountCreateV2Params');
  });

  it('f6-acceptance-4: skip [go] excludes the method for go only and the build stays clean', async () => {
    const { model, diagnostics } = await buildInlineSdkModel(specYaml, fixtureConfig);
    const accounts = findResource(model.resources, 'accounts');

    expect(findMethod(accounts.methods, 'legacy').excludedTargets).toEqual(['go']);
    expect(findMethod(accounts.methods, 'internal').excludedTargets).toEqual(['typescript']);
    expect(
      diagnostics.filter(
        ({ severity }) =>
          severity === DiagnosticSeverity.error || severity === DiagnosticSeverity.fatal,
      ),
    ).toEqual([]);
  });

  it('accounts.cards as subresource and method is Resource/HasConflict, and neither shadows the other', async () => {
    const { model, diagnostics } = await buildWithResources([
      '  accounts:',
      '    methods:',
      '      retrieve: get /accounts/{id}',
      '      cards: get /accounts/legacy',
      '    subresources:',
      '      cards:',
      '        methods:',
      '          retrieve: get /accounts/cards/{card_id}',
    ]);
    const accounts = findResource(model.resources, 'accounts');

    expect(diagnostics.find(({ code }) => code === 'Resource/HasConflict')).toMatchObject({
      severity: 'error',
      location: { config: { keyPath: 'resources.accounts.subresources.cards' } },
    });
    expect(accounts.methods.map(({ name }) => name)).toEqual(['retrieve']);
    expect(accounts.subresources).toEqual([]);
  });

  it('a $client method named like a top-level resource is Resource/HasConflict', async () => {
    const { model, diagnostics } = await buildWithResources([
      '  $client:',
      '    methods:',
      '      health: get /health',
      '      accounts: get /accounts/legacy',
      '  accounts:',
      '    methods:',
      '      retrieve: get /accounts/{id}',
    ]);

    expect(listCodes(diagnostics)).toEqual(['Resource/HasConflict']);
    expect(model.resources).toEqual([]);
    expect(model.client.methods.map(({ name }) => name)).toEqual(['health']);
  });

  it('a $shared method is Resource/SharedHasMethod, and $shared stays models-only', async () => {
    const { model, diagnostics } = await buildWithResources([
      '  $shared:',
      '    models: { account: Account }',
      '    methods:',
      '      health: get /health',
      '  accounts:',
      '    methods:',
      '      retrieve: get /accounts/{id}',
    ]);

    expect(diagnostics.find(({ code }) => code === 'Resource/SharedHasMethod')).toMatchObject({
      severity: 'error',
      location: { config: { keyPath: 'resources.$shared.methods.health' } },
    });
    expect(model.resources.map(({ name }) => name)).toEqual(['accounts']);
    expect(model.client.methods).toEqual([]);
    expect(model.models.map(({ name, resourcePath }) => [name, resourcePath])).toEqual([
      ['Account', ['$shared']],
    ]);
  });

  it('no methods is NoHTTPMethodFound, a Fatal that stops the run', async () => {
    const build = buildWithResources(['  accounts:', '    models: { account: Account }']);

    await expect(build).rejects.toBeInstanceOf(PipelineStoppedException);
    await expect(build).rejects.toMatchObject({
      diagnostic: { code: 'NoHTTPMethodFound', severity: 'fatal' },
    });
  });

  it('subresources nest to any depth, inheriting excluded targets', async () => {
    const { model } = await buildWithResources([
      '  accounts:',
      '    skip: [go]',
      '    subresources:',
      '      cards:',
      '        only: [typescript, go]',
      '        subresources:',
      '          details:',
      '            methods:',
      '              retrieve: get /accounts/cards/{card_id}',
    ]);
    const cards = findResource(findResource(model.resources, 'accounts').subresources, 'cards');
    const details = findResource(cards.subresources, 'details');

    expect(details.excludedTargets).toEqual(cards.excludedTargets);
    expect(details.excludedTargets).toContain('go');
    expect(details.excludedTargets).toContain('python');
    expect(details.excludedTargets).not.toContain('typescript');
    expect(findMethod(details.methods, 'retrieve').excludedTargets).toEqual(
      details.excludedTargets,
    );
  });

  it('skip beats only with Unsupported/SkipAndOnly', async () => {
    const { model, diagnostics } = await buildWithResources([
      '  accounts:',
      '    methods:',
      "      retrieve: { endpoint: 'get /accounts/{id}', skip: [go], only: [python] }",
    ]);

    expect(listCodes(diagnostics)).toEqual(['Unsupported/SkipAndOnly']);
    expect(findResource(model.resources, 'accounts').methods[0]?.excludedTargets).toEqual(['go']);
  });

  it('reads models declared under sub-resources at any depth, with the path of their resource', async () => {
    const { model, diagnostics } = await buildWithResources([
      '  accounts:',
      '    methods:',
      '      retrieve: get /accounts/{id}',
      '    subresources:',
      '      cards:',
      '        models: { account: Account }',
      '        subresources:',
      '          details:',
      '            models: { detail: Account }',
    ]);

    expect(model.models.map(({ name, resourcePath }) => [name, resourcePath])).toEqual([
      ['Account', ['accounts', 'cards']],
      ['Detail', ['accounts', 'cards', 'details']],
    ]);
    expect(diagnostics.filter(({ code }) => code === 'Config/NotYetHonoured')).toEqual([]);
  });

  it('an alias to a missing method, to another alias, or to another resource is Method/AliasTargetInvalid', async () => {
    const { model, diagnostics } = await buildWithResources([
      '  accounts:',
      '    methods:',
      '      retrieve: get /accounts/{id}',
      '      get: { type: alias, to: retrieve }',
      '      fetch: { type: alias, to: get }',
      '      card: { type: alias, to: cards.retrieve }',
      '      nothing: { type: alias }',
    ]);

    expect(listCodes(diagnostics)).toEqual([
      'Method/AliasTargetInvalid',
      'Method/AliasTargetInvalid',
      'Method/AliasTargetInvalid',
    ]);
    expect(findResource(model.resources, 'accounts').methods.map(({ name }) => name)).toEqual([
      'retrieve',
      'get',
    ]); // An alias of an alias names a method that exists, so the message says why it is refused (#28).
    expect(diagnostics[0]?.message).toBe(
      "The alias resources.accounts.methods.fetch points to 'get', which is itself an alias; an alias must point to an http method of the same resource.",
    );
  });

  it('a malformed endpoint is Endpoint/NotHttp, a path without / is Method/PathNotValid, a websocket event URI naming nothing is Reference/NotFound', async () => {
    const { model, diagnostics } = await buildWithResources([
      '  accounts:',
      '    methods:',
      '      retrieve: get /accounts/{id}',
      '      shouting: GET /accounts/{id}',
      '      relative: get accounts',
      '      empty: { skip: [go] }',
      "      live: { type: websocket, path: /live, client_event_schema_uri: '#/a', server_event_schema_uri: '#/b' }",
    ]);

    expect(listTreeFindings(diagnostics).map(({ code, severity }) => [code, severity])).toEqual([
      ['Endpoint/NotHttp', 'error'],
      ['Endpoint/NotHttp', 'error'],
      ['Reference/NotFound', 'error'],
      ['Reference/NotFound', 'error'],
      ['Method/PathNotValid', 'warning'],
    ]);
    expect(findResource(model.resources, 'accounts').methods.map(({ name }) => name)).toEqual([
      'retrieve',
    ]);
  });

  it('an empty resource name is Resource/HasEmptyName and a name that is not snake_case is Name/NotSnakeCase', async () => {
    const { model, diagnostics } = await buildWithResources([
      "  '':",
      '    methods:',
      '      health: get /health',
      '  Accounts:',
      '    methods:',
      '      retrieve: get /accounts/{id}',
    ]);

    expect(diagnostics.map(({ code, severity }) => [code, severity])).toEqual(
      expect.arrayContaining([
        ['Resource/HasEmptyName', 'error'],
        ['Name/NotSnakeCase', 'note'],
      ]),
    );
    expect(model.resources.map(({ name }) => name)).toEqual(['Accounts']);
  });

  it('a conflicting method is not mapped, so an alias of it is dropped and it raises nothing of its own', async () => {
    const { model, diagnostics } = await buildWithResources([
      '  accounts:',
      '    methods:',
      '      retrieve: get /accounts/{id}',
      '      card: { type: alias, to: cards }',
      '      cards: GET /accounts/legacy',
      '    subresources:',
      '      cards:',
      '        methods:',
      '          retrieve: GET /accounts/cards/{card_id}',
    ]);

    expect(listCodes(diagnostics)).toEqual(['Resource/HasConflict']);
    expect(findResource(model.resources, 'accounts').methods.map(({ name }) => name)).toEqual([
      'retrieve',
    ]);
  });

  it('keys $client and $shared cannot apply are Config/KeyNotApplicable, never silently dropped', async () => {
    const { diagnostics } = await buildWithResources([
      '  $client:',
      '    description: The client.',
      '    custom: true',
      '    deprecated: Old.',
      '    methods:',
      '      health: get /health',
      '  $shared:',
      '    description: Shared models.',
      '    skip: [go]',
      '    models: { account: Account }',
      '  accounts:',
      '    methods:',
      '      retrieve: get /accounts/{id}',
    ]);

    expect(
      listTreeFindings(diagnostics)
        .filter(({ code }) => code === 'Config/KeyNotApplicable')
        .map(({ location, severity }) => [location.config?.keyPath, severity]),
    ).toEqual(
      [
        'resources.$client.description',
        'resources.$client.custom',
        'resources.$client.deprecated',
        'resources.$shared.description',
        'resources.$shared.skip',
      ].map((keyPath) => [keyPath, DiagnosticSeverity.error]),
    );
    expect(listCodes(diagnostics)).not.toContain('Config/NotYetHonoured');
  });

  it('to on an http method is Config/KeyNotApplicable, and so is endpoint on an alias', async () => {
    const { diagnostics } = await buildWithResources([
      '  accounts:',
      '    methods:',
      "      retrieve: { endpoint: 'get /accounts/{id}', to: fetch }",
      "      fetch: { type: alias, to: retrieve, endpoint: 'get /accounts/legacy' }",
    ]);

    expect(
      listTreeFindings(diagnostics).map(({ code, location }) => [code, location.config?.keyPath]),
    ).toEqual([
      ['Config/KeyNotApplicable', 'resources.accounts.methods.retrieve.to'],
      ['Config/KeyNotApplicable', 'resources.accounts.methods.fetch.endpoint'],
    ]);
  });

  it('custom: true sets isCustom', async () => {
    const { model } = await buildWithResources([
      '  accounts:',
      '    custom: true',
      '    methods:',
      '      retrieve: get /accounts/{id}',
    ]);

    expect(findResource(model.resources, 'accounts').isCustom).toBe(true);
  });

  it('document: false sets isDocumented false, and a resource is documented by default', async () => {
    const { model, diagnostics } = await buildWithResources([
      '  accounts:',
      '    document: false',
      '    methods:',
      '      retrieve: get /accounts/{id}',
    ]);

    expect(findResource(model.resources, 'accounts').isDocumented).toBe(false);
    expect(listCodes(diagnostics)).not.toContain('Config/NotYetHonoured');
    const { model: defaulted } = await buildWithResources([
      '  accounts:',
      '    methods:',
      '      retrieve: get /accounts/{id}',
    ]);
    expect(findResource(defaulted.resources, 'accounts').isDocumented).toBe(true);
  });

  it('standalone_api: true sets isStandaloneApi on the resource and on the models it declares, false by default', async () => {
    const { model } = await buildWithResources([
      '  accounts:',
      '    methods:',
      '      retrieve: get /accounts/{id}',
      '    subresources:',
      '      cards:',
      '        standalone_api: true',
      '        models:',
      '          account: "#/components/schemas/Account"',
      '        methods:',
      '          retrieve: get /accounts/cards/{card_id}',
    ]);
    const accounts = findResource(model.resources, 'accounts');

    expect(accounts.isStandaloneApi).toBe(false);
    expect(findResource(accounts.subresources, 'cards').isStandaloneApi).toBe(true);
    expect(model.models.find(({ name }) => name === 'Account')?.isStandaloneApi).toBe(true);
  });
});

describe('ResourceTreeService: resource default headers (F10, M2a task 27)', () => {
  it('a sub-resource inherits X-Cards, and the nearest resource wins for a name in any case', async () => {
    const { model, diagnostics } = await buildWithResources([
      '  accounts:',
      '    default_request_options:',
      "      headers: { X-Cards: '1', X-Scope: outer }",
      '    methods:',
      '      retrieve: get /accounts/{id}',
      '    subresources:',
      '      cards:',
      '        default_request_options:',
      '          headers: { x-scope: inner }',
      '        methods:',
      '          retrieve: get /accounts/cards/{card_id}',
    ]);
    const accounts = findResource(model.resources, 'accounts');

    expect(listCodes(diagnostics)).toEqual([]);
    expect(accounts.defaultHeaders).toEqual([
      { name: 'X-Cards', value: '1' },
      { name: 'X-Scope', value: 'outer' },
    ]);
    expect(findResource(accounts.subresources, 'cards').defaultHeaders).toEqual([
      { name: 'X-Cards', value: '1' },
      { name: 'x-scope', value: 'inner' },
    ]);
  });

  it('two spellings of one header on a resource are one header, the later winning (OD-24, OD-29)', async () => {
    const { model, diagnostics } = await buildWithResources([
      '  accounts:',
      '    default_request_options:',
      '      headers: { X-A: one, X-B: b, x-a: two }',
      '    methods:',
      '      retrieve: get /accounts/{id}',
    ]);

    expect(listCodes(diagnostics)).toEqual([]);
    expect(findResource(model.resources, 'accounts').defaultHeaders).toEqual([
      { name: 'X-B', value: 'b' },
      { name: 'x-a', value: 'two' },
    ]);
  });

  it('a resource without default_request_options sends no headers of its own', async () => {
    const { model } = await buildInlineSdkModel(specYaml, fixtureConfig);

    expect(findResource(model.resources, 'accounts').defaultHeaders).toEqual([]);
  });

  it('a header whose value is not a string is Config/NotYetHonoured at its key and is not sent', async () => {
    const { model, diagnostics } = await buildWithResources([
      '  accounts:',
      '    default_request_options:',
      "      headers: { X-Count: 2, X-Cards: '1' }",
      '    methods:',
      '      retrieve: get /accounts/{id}',
    ]);

    expect(
      listTreeFindings(diagnostics).map(({ code, severity, location }) => [
        code,
        severity,
        location.config?.keyPath,
      ]),
    ).toEqual([
      [
        'Config/NotYetHonoured',
        DiagnosticSeverity.error,
        'resources.accounts.default_request_options.headers.X-Count',
      ],
    ]);
    expect(findResource(model.resources, 'accounts').defaultHeaders).toEqual([
      { name: 'X-Cards', value: '1' },
    ]);
  });

  it('default_request_options is Config/NotYetHonoured under $client and Config/KeyNotApplicable under $shared', async () => {
    const { diagnostics } = await buildWithResources([
      '  $client:',
      '    default_request_options:',
      "      headers: { X-Client: '1' }",
      '    methods:',
      '      health: get /health',
      '  $shared:',
      '    default_request_options:',
      "      headers: { X-Shared: '1' }",
      '    models: { account: Account }',
      '  accounts:',
      '    methods:',
      '      retrieve: get /accounts/{id}',
    ]);

    expect(
      listTreeFindings(diagnostics).map(({ code, severity, location }) => [
        code,
        severity,
        location.config?.keyPath,
      ]),
    ).toEqual([
      [
        'Config/NotYetHonoured',
        DiagnosticSeverity.error,
        'resources.$client.default_request_options',
      ],
      [
        'Config/KeyNotApplicable',
        DiagnosticSeverity.error,
        'resources.$shared.default_request_options',
      ],
    ]);
  });
});
