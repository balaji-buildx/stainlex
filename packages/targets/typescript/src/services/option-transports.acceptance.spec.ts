import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { createConfigModule } from '@stainlex/config';
import { DiagnosticCollector, diagnosticCatalogue } from '@stainlex/diagnostics';
import { createOpenapiModule, NodeRemoteDocumentFetcher } from '@stainlex/openapi';
import { createSdkModelModule, type ISdkModel } from '@stainlex/sdk-model';
import { createSourcePositionsModule } from '@stainlex/source-positions';
import type { IOutputFile } from '@stainlex/writer-kit';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { createTypescriptModule } from '../typescript.module.js';
import {
  createStubServer,
  type IReceivedRequest,
  importGeneratedClient,
} from './stub-server.spec-support.js';
import { compileStrictly } from './typescript-compile.spec-support.js';

const context = { generatorVersion: '0.0.0-test' };
const { yamlSourceService } = createSourcePositionsModule();
const configModule = createConfigModule(yamlSourceService);
const openapiModule = createOpenapiModule(yamlSourceService, new NodeRemoteDocumentFetcher(null));
const { sdkModelBuilderService, modelNamingService } = createSdkModelModule(
  openapiModule,
  configModule,
);
const { typeScriptWriter } = createTypescriptModule(modelNamingService);
const temporaryDirectory = mkdtempSync(join(tmpdir(), 'stainlex-option-transports-'));
const stubServer = createStubServer();

/** The package name the generated tests import, which the strict compile maps to the SDK's entry. */
const packageName = 'acme';

beforeAll(async () => {
  await stubServer.start();
});

afterAll(async () => {
  await stubServer.stop();
  rmSync(temporaryDirectory, { recursive: true, force: true });
});

/**
 * An API with a bearer token, a listing, a create whose body has a `tenant` of its own, and two
 * reads under `/accounts/{account_id}`: one where the account is the positional argument, and one
 * where it is a field of the params object.
 */
const specYaml = [
  'openapi: 3.0.3',
  'info: { title: Transports, version: 1.0.0 }',
  'security: [{ BearerAuth: [] }]',
  'components:',
  '  securitySchemes:',
  '    BearerAuth: { type: http, scheme: bearer }',
  'paths:',
  '  /cards:',
  '    get:',
  "      responses: { '204': { description: ok } }",
  '    post:',
  '      requestBody:',
  '        content:',
  '          application/json:',
  '            schema:',
  '              type: object',
  '              properties: { name: { type: string }, tenant: { type: string } }',
  "      responses: { '204': { description: ok } }",
  '  /accounts/{account_id}:',
  '    get:',
  '      parameters:',
  '        - { name: account_id, in: path, required: true, schema: { type: string } }',
  "      responses: { '204': { description: ok } }",
  '  /accounts/{account_id}/cards/{card_id}:',
  '    get:',
  '      parameters:',
  '        - { name: account_id, in: path, required: true, schema: { type: string } }',
  '        - { name: card_id, in: path, required: true, schema: { type: string } }',
  "      responses: { '204': { description: ok } }",
].join('\n');

/** The config: default headers, and one option per transport location. */
const configYaml = [
  'organization: { name: acme }',
  'environments: { production: https://api.acme.example }',
  'client_settings:',
  '  default_headers:',
  '    X-Source: config',
  '    X-Kept: kept',
  '    Authorization: from-config',
  '  opts:',
  '    api_key: { type: string, auth: { security_scheme: BearerAuth } }',
  '    acme_version: { type: string, default: v3, send_in_header: Acme-Version }',
  '    beta: { type: string, nullable: true, send_in_header: X-Beta }',
  '    trace: { type: string, nullable: true, send_as_query_param: trace }',
  '    tenant: { type: string, nullable: true, send_as_body_param: tenant }',
  '    account_id: { type: string, nullable: true, send_as_path_param: account_id }',
  'targets:',
  `  typescript: { package_name: ${packageName} }`,
  'resources:',
  '  cards:',
  '    methods:',
  '      list: get /cards',
  '      create: post /cards',
  '  accounts:',
  '    methods:',
  '      retrieve: get /accounts/{account_id}',
  '      retrieve_card: get /accounts/{account_id}/cards/{card_id}',
  '',
].join('\n');

/** A value these tests give a generated client option, a request header or a query member. */
type GeneratedValue = string | null | undefined;

/** The per-call options these tests pass. */
interface IGeneratedRequestOptions {
  headers?: Record<string, GeneratedValue>;
  query?: Record<string, GeneratedValue>;
}

/** The `cards` resource of the generated client. */
interface IGeneratedCards {
  list(options?: IGeneratedRequestOptions): PromiseLike<unknown>;
  create(body: Record<string, string>, options?: IGeneratedRequestOptions): PromiseLike<unknown>;
}

/** The `accounts` resource of the generated client. */
interface IGeneratedAccounts {
  retrieve(accountID?: string): PromiseLike<unknown>;
  retrieveCard(cardId: string, params?: Record<string, string>): PromiseLike<unknown>;
}

/** The constructor options these tests pass: option values, and the default headers and query. */
type GeneratedClientOptions = Record<string, GeneratedValue | Record<string, GeneratedValue>>;

/** The generated client, through the resources these tests call. */
interface IGeneratedClient {
  cards: IGeneratedCards;
  accounts: IGeneratedAccounts;
}

/** The part of the generated `src/client.ts` these tests import. */
interface IGeneratedClientModule {
  Acme: new (options: GeneratedClientOptions) => IGeneratedClient;
}

/** The SDK model and the files written from it. */
interface IBuiltSdk {
  model: ISdkModel;
  files: readonly IOutputFile[];
}

/**
 * Builds the transports API's SDK model through the real pipeline and writes it.
 *
 * @returns the SDK model and the written files.
 */
async function buildSdk(): Promise<IBuiltSdk> {
  const directory = mkdtempSync(join(temporaryDirectory, 'build-'));
  const specPath = join(directory, 'openapi.yml');
  const configPath = join(directory, 'stainless.yml');
  writeFileSync(specPath, specYaml);
  writeFileSync(configPath, configYaml);
  const collector = new DiagnosticCollector(diagnosticCatalogue);
  const configDocument = configModule.configLoaderService.load(configPath, collector);
  const config = configModule.configValidationService.validate(configDocument, collector);
  const spec = await openapiModule.specLoaderService.load(
    {
      specPaths: [specPath],
      allowRemoteRefs: false,
      readPaths: [],
      transforms: [],
      configPositions: null,
    },
    collector,
  );
  if (config === null || spec === null) {
    throw new Error('the transports fixture did not load');
  }
  const model = sdkModelBuilderService.build(
    {
      spec,
      configDocument,
      config,
      editions: configModule.editionService.resolve(config, collector, configDocument.positions),
      extensionScanTargets: { enabledTargets: ['typescript'], generatedTargets: ['typescript'] },
      reservedTypeNames: ['Array', 'Record'],
    },
    collector,
  );
  expect(collector.list().filter(({ code }) => code === 'Config/NotYetHonoured')).toEqual([]);
  return { model, files: await typeScriptWriter.write(model, context) };
}

let built: IBuiltSdk;
let Acme: IGeneratedClientModule['Acme'];

beforeAll(async () => {
  built = await buildSdk();
  ({ Acme } = await importGeneratedClient<IGeneratedClientModule>(built.files, temporaryDirectory));
});

/**
 * Builds a client pointed at the stub server, with an API key and the options given.
 *
 * @param options - the constructor options besides the base URL and the API key.
 * @returns the client.
 */
function createClient(options: GeneratedClientOptions = {}): IGeneratedClient {
  stubServer.reset(() => ({ body: {} }));
  return new Acme({ apiKey: 'k', ...options, baseURL: stubServer.baseUrl });
}

/**
 * Reads one header of the first request the stub received.
 *
 * @param name - the lowercase header name.
 * @returns its value, or `undefined` when the request did not carry it.
 */
function readHeader(name: string): string | string[] | undefined {
  const [headers = {}] = stubServer.receivedHeaders;
  return headers[name];
}

/**
 * Reads the first request the stub received.
 *
 * @returns the request.
 */
function readRequest(): IReceivedRequest {
  const [request] = stubServer.received;
  if (request === undefined) {
    throw new Error('no request was received');
  }
  return request;
}

describe('default headers and default query in TypeScript (F10 contract 7, D67)', () => {
  it('default_headers are sent, and a defaultHeaders option or a per-request value overrides them', async () => {
    await createClient().cards.list();
    expect([readHeader('x-source'), readHeader('x-kept')]).toEqual(['config', 'kept']);

    await createClient({ defaultHeaders: { 'X-Source': 'option' } }).cards.list();
    expect([readHeader('x-source'), readHeader('x-kept')]).toEqual(['option', 'kept']);

    await createClient({ defaultHeaders: { 'X-Source': 'option' } }).cards.list({
      headers: { 'X-Source': 'call' },
    });
    expect(readHeader('x-source')).toBe('call');
  });

  it('the D67 order: auth beats default_headers, and a defaultHeaders option beats auth', async () => {
    await createClient().cards.list();
    expect(readHeader('authorization')).toBe('Bearer k');

    await createClient({ defaultHeaders: { Authorization: 'from-option' } }).cards.list();
    expect(readHeader('authorization')).toBe('from-option');
  });

  it('defaultHeaders {X-A: null} per request removes X-A', async () => {
    await createClient({ defaultHeaders: { 'X-A': 'a' } }).cards.list();
    expect([readHeader('x-a'), readHeader('x-kept')]).toEqual(['a', 'kept']);

    await createClient({ defaultHeaders: { 'X-A': 'a' } }).cards.list({
      headers: { 'X-A': null, 'X-Kept': null },
    });

    expect([readHeader('x-a'), readHeader('x-kept')]).toEqual([undefined, undefined]);
  });

  it("defaultQuery {trace: '1'} is sent, and a per-request undefined removes it", async () => {
    await createClient({ defaultQuery: { trace: '1' } }).cards.list();
    expect(readRequest().url).toBe('/cards?trace=1');

    await createClient({ defaultQuery: { trace: '1' } }).cards.list({
      query: { trace: undefined },
    });
    expect(readRequest().url).toBe('/cards');
  });
});

describe('option transports in TypeScript (F10 contract 6, ruling N6, UNCONFIRMED)', () => {
  it('send_in_header sends the resolved value, and a null option or a per-request null sends nothing', async () => {
    await createClient().cards.list();
    expect([readHeader('acme-version'), readHeader('x-beta')]).toEqual(['v3', undefined]);

    await createClient({ acmeVersion: 'v5', beta: 'on' }).cards.list();
    expect([readHeader('acme-version'), readHeader('x-beta')]).toEqual(['v5', 'on']);

    await createClient().cards.list({ headers: { 'Acme-Version': null } });
    expect(readHeader('acme-version')).toBeUndefined();
  });

  it('send_as_query_param sends the option first, then the defaultQuery option, then the call', async () => {
    await createClient({ trace: 't1' }).cards.list();
    expect(readRequest().url).toBe('/cards?trace=t1');

    await createClient({ trace: 't1', defaultQuery: { trace: 'd' } }).cards.list();
    expect(readRequest().url).toBe('/cards?trace=d');

    await createClient({ trace: 't1' }).cards.list({ query: { trace: undefined } });
    expect(readRequest().url).toBe('/cards');
  });

  it('send_as_body_param joins the JSON body, and a null option sends nothing', async () => {
    await createClient({ tenant: 'ten' }).cards.create({ name: 'n' });
    expect(readRequest().body).toEqual({ tenant: 'ten', name: 'n' });

    await createClient().cards.create({ name: 'n' });
    expect(readRequest().body).toEqual({ name: 'n' });
  });

  it("a call's own body property wins", async () => {
    await createClient({ tenant: 'ten' }).cards.create({ name: 'n' });
    expect(readRequest().body).toEqual({ tenant: 'ten', name: 'n' });

    await createClient({ tenant: 'ten' }).cards.create({ name: 'n', tenant: 'own' });

    expect(readRequest().body).toEqual({ tenant: 'own', name: 'n' });
  });

  it('send_as_path_param fills a positional or params-field path parameter the call leaves out', async () => {
    await createClient({ accountID: 'acc_1' }).accounts.retrieve();
    expect(readRequest().url).toBe('/accounts/acc_1');

    await createClient({ accountID: 'acc_1' }).accounts.retrieve('acc/2');
    expect(readRequest().url).toBe('/accounts/acc%2F2');

    await createClient({ accountID: 'acc_1' }).accounts.retrieveCard('card_1');
    expect(readRequest().url).toBe('/accounts/acc_1/cards/card_1');

    await createClient({ accountID: 'acc_1' }).accounts.retrieveCard('card_1', {
      account_id: 'acc_3',
    });
    expect(readRequest().url).toBe('/accounts/acc_3/cards/card_1');
  });

  it('a path transport with neither value throws and sends nothing', async () => {
    const client = createClient();
    let thrown: unknown = null;
    try {
      await client.accounts.retrieve();
    } catch (error) {
      thrown = error;
    }

    expect(thrown instanceof Error ? thrown.constructor.name : thrown).toBe('AcmeError');
    expect(() => client.accounts.retrieveCard('card_1')).toThrow(/account_id/);
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(stubServer.received).toEqual([]);
  });

  it('the SDK compiles strictly, with its generated tests, and nothing is unwritable', () => {
    expect(typeScriptWriter.findUnwritableShapes(built.model)).toEqual([]);
    const outcome = compileStrictly(built.files, temporaryDirectory, packageName);

    expect(outcome.output).toBe('');
    expect(outcome.status).toBe(0);
  });
});
