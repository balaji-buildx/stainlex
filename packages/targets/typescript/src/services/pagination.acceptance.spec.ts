import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { createConfigModule } from '@stainlex/config';
import {
  DiagnosticCollector,
  diagnosticCatalogue,
  DiagnosticSeverity,
  type IDiagnostic,
} from '@stainlex/diagnostics';
import { createOpenapiModule, NodeRemoteDocumentFetcher } from '@stainlex/openapi';
import { createSdkModelModule, type ISdkModel } from '@stainlex/sdk-model';
import { createSourcePositionsModule } from '@stainlex/source-positions';
import type { IOutputFile } from '@stainlex/writer-kit';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { createTypescriptModule } from '../typescript.module.js';
import {
  createStubServer,
  importGeneratedClient,
  type IReceivedRequest,
  type StubHandler,
} from './stub-server.spec-support.js';
import {
  compileStrictly,
  compileWithIsolatedModules,
} from '../test-support/typescript-compile.spec-support.js';

const context = { generatorVersion: '0.0.0-test' };
const { yamlSourceService } = createSourcePositionsModule();
const configModule = createConfigModule(yamlSourceService);
const openapiModule = createOpenapiModule(yamlSourceService, new NodeRemoteDocumentFetcher(null));
const { sdkModelBuilderService, modelNamingService } = createSdkModelModule(
  openapiModule,
  configModule,
);
const { typeScriptWriter } = createTypescriptModule(modelNamingService);
const temporaryDirectory = mkdtempSync(join(tmpdir(), 'stainlex-pagination-'));

/** A cards API whose list endpoints carry the fields every page kind needs. */
const cardsSpec = [
  'openapi: 3.0.3',
  'info: { title: Cards, version: 1.0.0 }',
  'paths:',
  '  /cards:',
  '    get:',
  '      parameters:',
  '        - { name: limit, in: query, schema: { type: integer } }',
  '        - { name: starting_after, in: query, schema: { type: string } }',
  '        - { name: ending_before, in: query, schema: { type: string } }',
  '        - { name: after, in: query, schema: { type: string } }',
  '        - { name: offset, in: query, schema: { type: integer } }',
  '        - { name: page, in: query, schema: { type: integer } }',
  '      responses:',
  '        "200":',
  '          description: A page of cards.',
  '          content:',
  '            application/json:',
  '              schema:',
  '                type: object',
  '                required: [data]',
  '                properties:',
  "                  data: { type: array, items: { $ref: '#/components/schemas/Card' } }",
  '                  has_more: { type: boolean }',
  '                  next_cursor: { type: string, nullable: true }',
  '                  total: { type: integer }',
  '                  total_pages: { type: integer }',
  '  /scim_cards:',
  '    get:',
  '      parameters:',
  '        - { name: starting_after, in: query, schema: { type: string } }',
  '      responses:',
  '        "200":',
  '          description: A page of cards, as SCIM.',
  '          content:',
  '            application/scim+json:',
  '              schema:',
  '                type: object',
  '                required: [data]',
  '                properties:',
  "                  data: { type: array, items: { $ref: '#/components/schemas/Card' } }",
  '                  has_more: { type: boolean }',
  '  /all_cards:',
  '    get:',
  '      responses:',
  '        "200":',
  '          description: Every card.',
  '          content:',
  '            application/json:',
  "              schema: { type: array, items: { $ref: '#/components/schemas/Card' } }",
  '  /cards/search:',
  '    post:',
  '      requestBody:',
  '        content:',
  '          application/json:',
  '            schema: { type: object, properties: { cursor: { type: string }, name: { type: string } } }',
  '      responses:',
  '        "200":',
  '          description: A page of matches.',
  '          content:',
  '            application/json:',
  '              schema:',
  '                type: object',
  '                required: [data]',
  '                properties:',
  "                  data: { type: array, items: { $ref: '#/components/schemas/Card' } }",
  '                  next_cursor: { type: string, nullable: true }',
  '  /things:',
  '    get:',
  '      parameters:',
  '        - { name: starting_after, in: query, schema: { type: string } }',
  '      responses:',
  '        "200":',
  '          description: A page of things.',
  '          content:',
  '            application/json:',
  '              schema:',
  '                type: object',
  '                required: [data]',
  '                properties:',
  '                  data: { type: array, items: { type: object, properties: { id: { type: string } } } }',
  '                  has_more: { type: boolean }',
  '  /cards/filtered:',
  '    post:',
  '      parameters: [{ name: after, in: query, schema: { type: string } }]',
  "      requestBody: { content: { application/json: { schema: { allOf: [{ $ref: '#/components/schemas/CardFilter' }, { type: object, properties: { name: { type: string } } }] } } } }",
  '      responses:',
  '        "200":',
  '          description: A page of filtered cards.',
  "          content: { application/json: { schema: { type: object, required: [data], properties: { data: { type: array, items: { $ref: '#/components/schemas/Card' } }, next_cursor: { type: string }, has_more: { type: boolean } } } } }",
  '  /cards/{card_id}:',
  '    get:',
  '      parameters:',
  '        - { name: card_id, in: path, required: true, schema: { type: string } }',
  '      responses:',
  '        "200":',
  '          description: A card.',
  '          content:',
  '            application/json:',
  "              schema: { $ref: '#/components/schemas/Card' }",
  'components:',
  '  schemas:',
  '    Card: { type: object, required: [id], properties: { id: { type: string } } }',
  '    CardsCursorIDPage: { type: object, properties: { id: { type: string } } }',
  '    CardFilter:',
  '      oneOf:',
  '        - { type: object, properties: { brand: { type: string } } }',
  '        - { type: object, properties: { issuer: { type: string } } }',
  '',
].join('\n');

/** Tags a fragment with its purpose. */
const purpose = (name: string, extra = ''): string =>
  `x-stainless-pagination-property: { purpose: ${name}${extra} }`;

/** The items of a page, `data`, as every object-bodied scheme below declares them. */
const dataItems = `      data: { type: array, ${purpose('items')} }`;

/** A cursor-id scheme with backward paging. */
const cursorIdScheme = [
  '  - name: cursor_id_page',
  '    type: cursor_id',
  '    request:',
  `      starting_after: { type: string, ${purpose('next_cursor_id_param')} }`,
  `      ending_before: { type: string, ${purpose('previous_cursor_id_param')} }`,
  '    response:',
  '      data:',
  '        type: array',
  `        ${purpose('items')}`,
  `        items: { type: object, properties: { id: { type: string, ${purpose('cursor_item_id')} } } }`,
  `      has_more: { type: boolean, ${purpose('has_next_page')} }`,
];

/** A cursor scheme. */
const cursorScheme = (extraLines: readonly string[] = []): string[] => [
  '  - name: cursor_page',
  '    type: cursor',
  ...extraLines,
  '    request:',
  `      after: { type: string, ${purpose('next_cursor_param')} }`,
  '    response:',
  dataItems,
  `      next_cursor: { type: string, ${purpose('next_cursor_field')} }`,
  `      has_more: { type: boolean, ${purpose('has_next_page')} }`,
];

/** A cursor-url scheme that reads the next URL from the `Link` header. */
const linkScheme = [
  '  - name: link_page',
  '    type: cursor_url',
  '    response:',
  dataItems,
  `      next: { type: string, ${purpose('cursor_url_field', ', from_header: Link')} }`,
];

/** An offset scheme with a total. */
const offsetScheme = [
  '  - name: offset_page',
  '    type: offset',
  '    request:',
  `      offset: { type: integer, ${purpose('offset_count_param')} }`,
  '    response:',
  dataItems,
  `      total: { type: integer, ${purpose('offset_total_count_field')} }`,
];

/** A page-number scheme with a page count. */
const pageNumberScheme = [
  '  - name: numbered_page',
  '    type: page_number',
  '    request:',
  `      page: { type: integer, ${purpose('page_number_param')} }`,
  '    response:',
  dataItems,
  `      total_pages: { type: integer, ${purpose('total_page_count_field')} }`,
];

/** A single page whose body is the item array. */
const topLevelArrayScheme = [
  '  - name: single_page',
  '    type: fake_page',
  '    response:',
  `      items: { type: array, ${purpose('items', ', is_top_level_array: true')} }`,
];

/** A cursor scheme whose cursor travels in the JSON body. */
const bodyCursorScheme = [
  '  - name: search_page',
  '    type: cursor',
  '    param_location: body',
  '    request:',
  `      cursor: { type: string, ${purpose('next_cursor_param')} }`,
  '    response:',
  dataItems,
  `      next_cursor: { type: string, ${purpose('next_cursor_field')} }`,
];

/** One build: its SDK model, its findings and what the writer wrote. */
interface IBuiltSdk {
  model: ISdkModel;
  diagnostics: readonly IDiagnostic[];
  files: readonly IOutputFile[];
}

/** The JSON body a search request sends. */
interface ISearchBody {
  name?: string;
  cursor?: string;
}

/** One card, as the stub sends it. */
interface ICard {
  id: string;
}

/** The page surface the tests drive. */
interface IGeneratedPage {
  hasNextPage(): boolean;
  getNextPage(): Promise<IGeneratedPage>;
  getPaginatedItems(): ICard[];
  iterPages(): AsyncIterable<IGeneratedPage>;
  [Symbol.asyncIterator](): AsyncIterator<ICard>;
}

/** An unawaited list call: a promise of the first page that also iterates every item. */
type GeneratedPagePromise = Promise<IGeneratedPage> & AsyncIterable<ICard>;

/** A list method of the generated client. */
type GeneratedListMethod = (params?: Record<string, unknown>) => GeneratedPagePromise;

/** The generated client, as the tests reach its resources. */
interface IGeneratedClient {
  cards: Record<string, GeneratedListMethod>;
}

/** The part of a generated `src/client.ts` these tests import. */
interface IGeneratedClientModule {
  Acme: new (options: Record<string, unknown>) => IGeneratedClient;
}

const stubServer = createStubServer();

beforeAll(async () => {
  await stubServer.start();
});

afterAll(async () => {
  await stubServer.stop();
  rmSync(temporaryDirectory, { recursive: true, force: true });
});

/**
 * Builds the cards SDK with the given schemes and methods through the real pipeline, and writes it.
 *
 * @param pagination - the `pagination` block's lines.
 * @param methods - the `cards` methods, each indented six spaces.
 * @param models - the `cards` resource's models, as the body of a flow mapping.
 * @param clientMethods - methods of the client itself, each indented six spaces.
 * @returns the SDK model, its findings and the written files (none when the build has errors).
 */
async function buildSdk(
  pagination: readonly string[],
  methods: readonly string[],
  models = 'card: Card',
  clientMethods: readonly string[] = [],
): Promise<IBuiltSdk> {
  const directory = mkdtempSync(join(temporaryDirectory, 'build-'));
  const specPath = join(directory, 'openapi.yml');
  const configPath = join(directory, 'stainless.yml');
  writeFileSync(specPath, cardsSpec);
  writeFileSync(
    configPath,
    [
      'organization: { name: acme }',
      'environments: { production: https://api.acme.example }',
      'pagination:',
      ...pagination,
      'targets:',
      '  typescript: { package_name: acme }',
      'resources:',
      '  cards:',
      `    models: { ${models} }`,
      '    methods:',
      ...methods.map((method) => `      ${method}`),
      ...(clientMethods.length === 0 ? [] : ['  $client:', '    methods:']),
      ...clientMethods.map((method) => `      ${method}`),
      '',
    ].join('\n'),
  );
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
    throw new Error('the pagination fixture did not load');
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
  const diagnostics = collector.list();
  const hasErrors = diagnostics.some(({ severity }) => severity === DiagnosticSeverity.error);
  return {
    model,
    diagnostics,
    files: hasErrors ? [] : await typeScriptWriter.write(model, context),
  };
}

/**
 * Writes a generated SDK to a fresh directory and builds its client against the stub server, with
 * retries off so every request the stub sees is one the SDK meant to send.
 *
 * @param files - the writer's output.
 * @returns the client.
 */
async function loadClient(files: readonly IOutputFile[]): Promise<IGeneratedClient> {
  const generated = await importGeneratedClient<IGeneratedClientModule>(files, temporaryDirectory);
  return new generated.Acme({ baseURL: stubServer.baseUrl, maxRetries: 0 });
}

/** Builds an SDK, loads its client and resets the stub to answer with `stub`. */
async function startSdk(
  pagination: readonly string[],
  methods: readonly string[],
  stubHandler: StubHandler,
): Promise<IGeneratedClient> {
  const { files } = await buildSdk(pagination, methods);
  stubServer.reset(stubHandler);
  return loadClient(files);
}

/**
 * Calls one list method of the generated client.
 *
 * @param client - the client.
 * @param name - the method's TypeScript name, for example `listCards`.
 * @param params - the params argument, if any.
 * @returns the unawaited page promise.
 */
function callList(
  client: IGeneratedClient,
  name: string,
  params?: Record<string, unknown>,
): GeneratedPagePromise {
  const method = client.cards[name];
  if (method === undefined) {
    throw new Error(`cards.${name} was not generated`);
  }
  return params === undefined ? method.call(client.cards) : method.call(client.cards, params);
}

/** Collects every item an async iterable yields. */
async function collect(items: AsyncIterable<ICard>): Promise<string[]> {
  const ids: string[] = [];
  for await (const item of items) {
    ids.push(item.id);
  }
  return ids;
}

/** The cards `card_<from>` to `card_<to>`. */
function cards(from: number, to: number): ICard[] {
  return Array.from({ length: Math.max(0, to - from + 1) }, (_, index) => ({
    id: `card_${from + index}`,
  }));
}

/** Reads one query parameter of a received request. */
function queryOf(request: IReceivedRequest | undefined, name: string): string | null {
  return new URL(request?.url ?? '/', 'http://stub').searchParams.get(name);
}

/** Lists the generated cards resource file. */
function cardsFileOf(files: readonly IOutputFile[]): string {
  return files.find(({ path }) => path === 'src/resources/cards.ts')?.content ?? '';
}

/** Asserts that a written SDK and its generated tests compile as both kinds of consumer (R35). */
function expectCompiles(files: readonly IOutputFile[]): void {
  const outcome = compileStrictly(files, temporaryDirectory, 'acme');

  expect(outcome.output).toBe('');
  expect(outcome.status).toBe(0);
}

describe('F13 TypeScript: how a list pages, and which scheme pages it', () => {
  it('a cursor_id list of 25 items in pages of 10 takes 3 requests, after card_10 then card_20', async () => {
    const client = await startSdk(cursorIdScheme, ['list_cards: get /cards'], (request) => {
      const after = Number((queryOf(request, 'starting_after') ?? 'card_0').slice('card_'.length));
      const page = cards(after + 1, Math.min(after + 10, 25));
      return { body: { data: page, has_more: after + 10 < 25 } };
    });

    const ids = await collect(callList(client, 'listCards', { limit: 10 }));

    expect(ids).toEqual(cards(1, 25).map(({ id }) => id));
    expect(stubServer.received.map((request) => queryOf(request, 'starting_after'))).toEqual([
      null,
      'card_10',
      'card_20',
    ]);
    expect(stubServer.received.map((request) => queryOf(request, 'limit'))).toEqual([
      '10',
      '10',
      '10',
    ]);
  });

  it('a cursor page with has_more: false and 10 items stops after one request', async () => {
    const client = await startSdk(cursorScheme(), ['list_cards: get /cards'], () => ({
      body: { data: cards(1, 10), has_more: false, next_cursor: 'card_10' },
    }));

    const ids = await collect(callList(client, 'listCards'));

    expect(ids).toHaveLength(10);
    expect(stubServer.received).toHaveLength(1);
  });

  it('a cursor_url scheme with from_header: Link follows the header URL, and stops when it is absent', async () => {
    const client = await startSdk(linkScheme, ['list_cards: get /cards'], (request, origin) =>
      queryOf(request, 'page') === '2'
        ? { body: { data: cards(3, 4) } }
        : {
            body: { data: cards(1, 2) },
            headers: { link: `<${origin}/cards?page=2>; rel="next"` },
          },
    );

    const ids = await collect(callList(client, 'listCards', { limit: 2 }));

    expect(ids).toEqual(['card_1', 'card_2', 'card_3', 'card_4']);
    expect(stubServer.received.map(({ url }) => url)).toEqual(['/cards?limit=2', '/cards?page=2']);
  });

  it('an empty first page stops at once, and continue_on_empty_items fetches the next', async () => {
    const stub: StubHandler = (request) =>
      queryOf(request, 'after') === null
        ? { body: { data: [], next_cursor: 'c2' } }
        : { body: { data: cards(1, 1), next_cursor: null } };
    const stopping = await startSdk(cursorScheme(), ['list_cards: get /cards'], stub);

    expect(await collect(callList(stopping, 'listCards'))).toEqual([]);
    expect(stubServer.received).toHaveLength(1);

    const continuing = await startSdk(
      cursorScheme(['    continue_on_empty_items: true']),
      ['list_cards: get /cards'],
      stub,
    );

    expect(await collect(callList(continuing, 'listCards'))).toEqual(['card_1']);
    expect(stubServer.received.map((request) => queryOf(request, 'after'))).toEqual([null, 'c2']);
  });

  it("list_cards and plain list, with no paginated key, return the only scheme's page; retrieve does not", async () => {
    const { model, files } = await buildSdk(cursorIdScheme, [
      'list_cards: get /cards',
      'list: get /cards',
      'retrieve: get /cards/{card_id}',
    ]);
    const methods = model.resources[0]?.methods ?? [];
    const source = cardsFileOf(files);

    expect(methods.map(({ name, pagination }) => [name, pagination?.schemeName ?? null])).toEqual([
      ['list_cards', 'cursor_id_page'],
      ['list', 'cursor_id_page'],
      ['retrieve', null],
    ]);
    expect(source).toContain('): PagePromise<CardsCursorIDPage, Card> {');
    expect(source).toContain("return this._client.getAPIList('/cards', CursorIDPage<Card>, {");
    expect(source).toContain(
      'retrieve(cardID: string, options?: RequestOptions): APIPromise<Card> {',
    );
    expectCompiles(files);
  });
});

describe('F13 TypeScript: Accept on a paginated call (T12, D5 M3)', () => {
  it('a page sent as application/scim+json asks for it in Accept on getAPIList', async () => {
    const { files } = await buildSdk(cursorIdScheme, ['list_scim: get /scim_cards']);
    const source = cardsFileOf(files);

    expect(source).toContain("return this._client.getAPIList('/scim_cards', CursorIDPage<Card>, {");
    expect(source).toContain(
      "headers: buildHeaders([{ Accept: 'application/scim+json' }, options?.headers])",
    );
    expectCompiles(files);
  });
});

describe('F13 TypeScript: page kinds, placement and manual control', () => {
  it('is_top_level_array reads the body as the items, and a fake page has no next page', async () => {
    const client = await startSdk(topLevelArrayScheme, ['list_all: get /all_cards'], () => ({
      body: cards(1, 3),
    }));

    const page = await callList(client, 'listAll');

    expect(page.getPaginatedItems().map(({ id }) => id)).toEqual(['card_1', 'card_2', 'card_3']);
    expect(page.hasNextPage()).toBe(false);
    expect(stubServer.received).toHaveLength(1);
  });

  it('a purpose on the wrong kind is Pagination/UnusedPurposeConfig, and nothing is written', async () => {
    const { diagnostics, files } = await buildSdk(
      [...linkScheme, `      offset: { type: integer, ${purpose('offset_count_param')} }`],
      ['list_cards: get /cards'],
    );

    expect(
      diagnostics
        .filter(({ code }) => code.startsWith('Pagination/'))
        .map(({ code, location }) => [code, location.config?.keyPath]),
    ).toEqual([
      [
        'Pagination/UnusedPurposeConfig',
        'pagination[0].response.offset.x-stainless-pagination-property.purpose',
      ],
    ]);
    expect(files).toEqual([]);
  });

  it('offset pages advance by the items received and stop at the total', async () => {
    const client = await startSdk(offsetScheme, ['list_cards: get /cards'], (request) => {
      const offset = Number(queryOf(request, 'offset') ?? '0');
      return { body: { data: cards(offset + 1, Math.min(offset + 4, 10)), total: 10 } };
    });

    expect(await collect(callList(client, 'listCards'))).toHaveLength(10);
    expect(stubServer.received.map((request) => queryOf(request, 'offset'))).toEqual([
      null,
      '4',
      '8',
    ]);
  });

  it('offset with continue_on_empty_items steps past an empty page by the page size, and stops when it has none (T43-c)', async () => {
    const continuingOffset = [
      ...offsetScheme.slice(0, 2),
      '    continue_on_empty_items: true',
      ...offsetScheme.slice(2, 4),
      `      limit: { type: integer, ${purpose('max_per_page')} }`,
      ...offsetScheme.slice(4),
    ];
    // A request past the sixth fails, so an SDK that re-requests one offset fails instead of hanging.
    const stub: StubHandler = (request) => {
      const offset = Number(queryOf(request, 'offset') ?? '0');
      const page = offset === 0 ? [] : cards(offset + 1, offset + 2);
      return stubServer.received.length > 6
        ? { body: { message: 'looping' }, status: 500 }
        : { body: { data: page, total: 4 } };
    };
    const sized = await startSdk(continuingOffset, ['list_cards: get /cards'], stub);

    expect(await collect(callList(sized, 'listCards', { limit: 2 }))).toEqual(['card_3', 'card_4']);
    expect(stubServer.received.map((request) => queryOf(request, 'offset'))).toEqual([null, '2']);

    const unsized = await startSdk(continuingOffset, ['list_cards: get /cards'], stub);

    expect(await collect(callList(unsized, 'listCards'))).toEqual([]);
    expect(stubServer.received.map((request) => queryOf(request, 'offset'))).toEqual([null]);
  });

  it('page_number pages count up from the request page and stop at the page count', async () => {
    const client = await startSdk(pageNumberScheme, ['list_cards: get /cards'], (request) => {
      const page = Number(queryOf(request, 'page') ?? '1');
      return { body: { data: cards(page * 2 - 1, page * 2), total_pages: 3 } };
    });

    expect(await collect(callList(client, 'listCards', { page: 1 }))).toHaveLength(6);
    expect(stubServer.received.map((request) => queryOf(request, 'page'))).toEqual(['1', '2', '3']);
  });

  it('param_location: body writes the next cursor into the JSON body', async () => {
    const client = await startSdk(
      bodyCursorScheme,
      ['search: { endpoint: post /cards/search, paginated: true }'],
      (request) =>
        (request.body as ISearchBody | null)?.cursor === undefined
          ? { body: { data: cards(1, 1), next_cursor: 'c2' } }
          : { body: { data: cards(2, 2), next_cursor: null } },
    );

    expect(await collect(callList(client, 'search', { name: 'x' }))).toEqual(['card_1', 'card_2']);
    expect(stubServer.received.map(({ method, url, body }) => [method, url, body])).toEqual([
      ['POST', '/cards/search', { name: 'x' }],
      ['POST', '/cards/search', { name: 'x', cursor: 'c2' }],
    ]);
  });

  it('exposes hasNextPage, getNextPage and iterPages, pages backwards from ending_before, and throws on getNextPage past the last page (contract 4)', async () => {
    const client = await startSdk(cursorIdScheme, ['list_cards: get /cards'], (request) => {
      const before = queryOf(request, 'ending_before');
      return before === 'card_7'
        ? { body: { data: cards(5, 6), has_more: true } }
        : { body: { data: cards(3, 4), has_more: false } };
    });

    const first = await callList(client, 'listCards', { ending_before: 'card_7' });
    const second = await first.getNextPage();

    expect(first.hasNextPage()).toBe(true);
    expect(second.getPaginatedItems().map(({ id }) => id)).toEqual(['card_3', 'card_4']);
    expect(second.hasNextPage()).toBe(false);
    await expect(second.getNextPage()).rejects.toThrow('No next page expected');
    expect(stubServer.received.map((request) => queryOf(request, 'ending_before'))).toEqual([
      'card_7',
      'card_5',
    ]);
    const pageSizes: number[] = [];
    for await (const page of first.iterPages()) {
      pageSizes.push(page.getPaginatedItems().length);
    }
    expect(pageSizes).toEqual([2, 2]);
  });

  it('every page kind compiles, with its generated tests, as both kinds of consumer (R35)', async () => {
    const { files } = await buildSdk(
      [
        ...cursorIdScheme,
        ...cursorScheme(),
        ...linkScheme,
        ...offsetScheme,
        ...pageNumberScheme,
        ...topLevelArrayScheme,
        ...bodyCursorScheme,
      ],
      [
        'list_cards: { endpoint: get /cards, paginated: cursor_id_page }',
        'list_by_cursor: { endpoint: get /cards, paginated: cursor_page }',
        'list_by_link: { endpoint: get /cards, paginated: link_page }',
        'list_by_offset: { endpoint: get /cards, paginated: offset_page }',
        'list_by_page: { endpoint: get /cards, paginated: numbered_page }',
        'list_all: get /all_cards',
        'search: { endpoint: post /cards/search, paginated: search_page }',
      ],
    );

    expect(files.map(({ path }) => path)).toContain('src/core/pagination.ts');
    expectCompiles(files);
  });

  // A consumer importing <pkg>/pagination resolves it through the built package's `exports` map,
  // under bundler and nodenext: artefacts' sdk-exports.acceptance.spec.ts (M2c task 105).
  it('src/pagination.ts re-exports the page machinery beside the page classes (T43-b)', async () => {
    const { files } = await buildSdk(cursorIdScheme, ['list_cards: get /cards']);

    const pagination = files.find(({ path }) => path === 'src/pagination.ts')?.content;

    expect(pagination).toContain("export * from './core/pagination';");
    expect(pagination).toContain('body: CursorIDPageResponse<Item>,');
  });

  it('the client namespace exports each page class, then its params and response types where written (AN client.ts:1089-1096)', async () => {
    const { files } = await buildSdk(
      [...cursorIdScheme, ...linkScheme, ...topLevelArrayScheme],
      ['list_cards: { endpoint: get /cards, paginated: cursor_id_page }'],
    );
    const client = files.find(({ path }) => path === 'src/client.ts')?.content ?? '';

    expect(client).toContain("import * as Pagination from './pagination';");
    expect(client).toContain(
      [
        '  export import CursorIDPage = Pagination.CursorIDPage;',
        '  export type CursorIDPageParams = Pagination.CursorIDPageParams;',
        '  export type CursorIDPageResponse<Item> = Pagination.CursorIDPageResponse<Item>;',
        '',
        '  export import LinkPage = Pagination.LinkPage;',
        '  export type LinkPageResponse<Item> = Pagination.LinkPageResponse<Item>;',
        '',
        '  export import SinglePage = Pagination.SinglePage;',
        '',
      ].join('\n'),
    );
    expect(client).not.toMatch(/LinkPageParams|SinglePageParams|SinglePageResponse/);
    expect(files.find(({ path }) => path === 'src/pagination.ts')?.content).not.toContain(
      '@deprecated',
    );
  });

  it('the client namespace compiles under isolatedModules, and names no type with export import (OD-56)', async () => {
    const { files } = await buildSdk(
      [...cursorIdScheme, ...linkScheme, ...topLevelArrayScheme],
      ['list_cards: { endpoint: get /cards, paginated: cursor_id_page }'],
    );
    const client = files.find(({ path }) => path === 'src/client.ts')?.content ?? '';
    const aliasedNames = [...client.matchAll(/export import (\w+) =/g)].map(([, name]) => name);

    expect(aliasedNames).toEqual(['CursorIDPage', 'LinkPage', 'SinglePage', 'Cards']);

    expect(compileWithIsolatedModules(files, temporaryDirectory)).toEqual({
      status: 0,
      output: '',
    });
  });

  it('writes no hasNextPage override for continue_on_empty_items without a stop field, and one with', async () => {
    const continuing = (scheme: readonly string[]): string[] => [
      ...scheme.slice(0, 2),
      '    continue_on_empty_items: true',
      ...scheme.slice(2),
    ];
    const unstoppable = await buildSdk(continuing(pageNumberScheme.slice(0, -1)), [
      'list_cards: get /cards',
    ]);
    const stoppable = await buildSdk(continuing(pageNumberScheme), ['list_cards: get /cards']);
    const pagesOf = async (built: IBuiltSdk): Promise<string> =>
      (await typeScriptWriter.write(built.model, context)).find(
        ({ path }) => path === 'src/pagination.ts',
      )?.content ?? '';

    expect(unstoppable.diagnostics.map(({ code }) => code)).toContain('Config/NotYetHonoured');
    expect(await pagesOf(unstoppable)).toContain('class NumberedPage');
    expect(await pagesOf(unstoppable)).not.toContain('override hasNextPage');
    expect(await pagesOf(stoppable)).toContain('override hasNextPage');
  });
});

describe('F13 TypeScript: the <Items>Page alias and max_per_page (Task 54)', () => {
  it('cards.list returns PagePromise<CardsCursorIDPage, Card>, the file declares export type CardsCursorIDPage = CursorIDPage<Card> once for two list methods', async () => {
    const { files } = await buildSdk(cursorIdScheme, [
      'list_cards: get /cards',
      'list: get /cards',
    ]);
    const source = cardsFileOf(files);

    expect(source.match(/export type CardsCursorIDPage =/g)).toHaveLength(1);
    expect(source).toContain('): PagePromise<CardsCursorIDPage, Card> {');
    expect(source).toContain('export type CardsCursorIDPage = CursorIDPage<Card>;');
    expectCompiles(files);
  });

  it('the alias is exported from the resource namespace and the index', async () => {
    const { files } = await buildSdk(cursorIdScheme, ['list_cards: get /cards']);
    const index = files.find(({ path }) => path === 'src/resources/index.ts')?.content;

    expect(cardsFileOf(files)).toMatch(/export \{[^}]*type CardsCursorIDPage as CardsCursorIDPage/);
    expect(index).toContain('type CardsCursorIDPage');
  });

  it('an inline item takes the response name in place of the list body, with its alias after it', async () => {
    const { files } = await buildSdk(cursorIdScheme, ['list_things: get /things']);
    const source = cardsFileOf(files);

    expect(source).toMatch(/export interface CardListThingsResponse \{\s+id\?: string;/);
    expect(source).toContain('ResponsesCursorIDPage = CursorIDPage<CardListThingsResponse>;');
    expect(source).toContain('<CardListThingsResponsesCursorIDPage, CardListThingsResponse> {');
    expectCompiles(files);
  });

  it('a clash with a declared model raises Model/GeneratedNameClash and writes no alias', async () => {
    const { diagnostics, files } = await buildSdk(
      cursorIdScheme,
      ['list_cards: get /cards'],
      'card: Card, cards_cursor_id_page: CardsCursorIDPage',
    );

    expect(
      diagnostics.filter(({ code }) => code === 'Model/GeneratedNameClash').map((d) => d.severity),
    ).toEqual(['error']);
    expect(files).toEqual([]);
  });

  it("a max_per_page field's doc starts with 'The most items one page can hold.'", async () => {
    const sizedOffset = [
      ...offsetScheme.slice(0, 4),
      `      limit: { type: integer, ${purpose('max_per_page')} }`,
      ...offsetScheme.slice(4),
    ];
    const { files } = await buildSdk(sizedOffset, ['list_by_offset: get /cards']);
    const source = files.find(({ path }) => path === 'src/pagination.ts')?.content ?? '';

    expect(source).toMatch(/\* The most items one page can hold\.\n\s*\*\/\n\s*limit\?: number;/);
  });

  it('a list method of the client declares its alias in top-level.ts, with a type-only import of the page class', async () => {
    const { files } = await buildSdk(
      cursorIdScheme,
      ['retrieve: get /cards/{card_id}'],
      'card: Card',
      ['list_all: get /cards'],
    );
    const topLevel = files.find(({ path }) => path === 'src/resources/top-level.ts')?.content ?? '';

    expect(topLevel).toContain('export type CardsCursorIDPage = CursorIDPage<Card>;');
    expect(topLevel).toMatch(
      /import type \{ CursorIDPage, CursorIDPageParams \} from '..\/pagination/,
    );
    expectCompiles(files);
  });
});

describe('F13 TypeScript: a paginated method’s params extend its page params (AN models.ts ModelListParams)', () => {
  it('CardListCardsParams extends CursorIDPageParams and keeps only the fields the scheme does not declare', async () => {
    const { files } = await buildSdk(cursorIdScheme, ['list_cards: get /cards']);
    const source = cardsFileOf(files);
    const params =
      /export interface CardListCardsParams extends CursorIDPageParams \{([\s\S]*?)\n\}/.exec(
        source,
      )?.[1];

    expect(params).toBeDefined();
    expect(params).toContain('limit?: number;');
    expect(params).not.toContain('starting_after');
    expect(params).not.toContain('ending_before');
    expect(source).toMatch(/import \{[^}]*type CursorIDPageParams[^}]*\} from '\.\.\/pagination';/);
    expectCompiles(files);
  });

  it("a client list method's params in top-level.ts extend the page params too", async () => {
    const { files } = await buildSdk(
      cursorIdScheme,
      ['retrieve: get /cards/{card_id}'],
      'card: Card',
      ['list_all: get /cards'],
    );
    const topLevel = files.find(({ path }) => path === 'src/resources/top-level.ts')?.content ?? '';

    expect(topLevel).toMatch(/export interface ListAllParams extends CursorIDPageParams \{/);
    expect(topLevel).toMatch(
      /import type \{[^}]*CursorIDPageParams[^}]*\} from '\.\.\/pagination';/,
    );
    expectCompiles(files);
  });

  it('a list method that is not paginated extends nothing', async () => {
    const { files } = await buildSdk(cursorIdScheme, [
      'list_cards: { endpoint: get /cards, paginated: false }',
    ]);

    expect(cardsFileOf(files)).toMatch(/export interface CardListCardsParams \{/);
  });
});

describe('F13 TypeScript: which page params a params type extends (223a fix round 1)', () => {
  const nullConsumer: IOutputFile = {
    path: 'src/null-cursor-consumer.ts',
    content: `import Acme from './index';\n\nexport const pages = new Acme({ baseURL: 'http://127.0.0.1:1' }).cards.listCards({ after: null });\n`,
  };

  it.each([
    ['nullable: true (AN PageCursorParams.page)', 'type: string, nullable: true'],
    ['an anyOf with a null variant (UNCONFIRMED)', "anyOf: [{ type: string }, { type: 'null' }]"],
  ])(
    'a request fragment marked %s writes `| null`, a required non-nullable response field is its type alone (OM-13), and a caller passing null compiles',
    async (_case, fragment) => {
      const hasMore = `      has_more: { type: boolean, ${purpose('has_next_page', ', required: true')} }`;
      const scheme = cursorScheme().map((line) =>
        line.includes('after:')
          ? `      after: { ${fragment}, ${purpose('next_cursor_param')} }`
          : line,
      );
      const { files } = await buildSdk(
        scheme.map((line) => (line.includes('has_more:') ? hasMore : line)),
        ['list_cards: get /cards'],
      );
      const pages = files.find(({ path }) => path === 'src/pagination.ts')?.content ?? '';

      expect(pages).toMatch(/export interface CursorPageParams \{\n\s*after\?: string \| null;/);
      expect(pages).toMatch(/next_cursor\?: string \| null;\n\s*has_more: boolean;\n\}/);
      expect(pages).toMatch(/\n\s*has_more: boolean;\n\n\s*constructor/);
      expectCompiles([...files, nullConsumer]);
    },
  );

  it('a method that lacks one of the scheme fields extends nothing and keeps its own fields', async () => {
    const { files } = await buildSdk(cursorIdScheme, ['list_things: get /things']);
    const source = cardsFileOf(files);

    expect(source).toMatch(
      /export interface CardListThingsParams \{\n\s*starting_after\?: string;/,
    );
    expect(source).not.toContain('CursorIDPageParams');
    expectCompiles(files);
  });

  it('a param_location: body scheme is extended by the body params, which leave out the cursor', async () => {
    const { files } = await buildSdk(bodyCursorScheme, [
      'search: { endpoint: post /cards/search, paginated: true }',
    ]);
    const params =
      /export interface CardSearchParams extends SearchPageParams \{([\s\S]*?)\n\}/.exec(
        cardsFileOf(files),
      )?.[1];

    expect(params).toContain('name?: string;');
    expect(params).not.toContain('cursor');
    expectCompiles(files);
  });

  it('a params type written as an intersection intersects the page params too', async () => {
    const { files } = await buildSdk(
      cursorScheme(),
      ['filter: { endpoint: post /cards/filtered, paginated: true }'],
      'card: Card, card_filter: CardFilter',
    );

    expect(cardsFileOf(files)).toMatch(
      /export type CardFilterParams = CursorPageParams &\s+CardFilter & \{/,
    );
    expectCompiles(files);
  });
});
