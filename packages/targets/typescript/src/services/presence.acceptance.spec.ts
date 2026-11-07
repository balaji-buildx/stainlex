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
import { createStubServer, importGeneratedClient } from './stub-server.spec-support.js';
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
const temporaryDirectory = mkdtempSync(join(tmpdir(), 'stainlex-presence-'));
const stubServer = createStubServer();

/** The package name the generated tests import, which the strict compile maps to the SDK's entry. */
const packageName = 'acme';

/**
 * A spec whose operations exercise presence (F19): sent defaults beside a query, a path and a body,
 * a default that does not fit its type, filled and passed constants, and empty objects as a
 * parameter, a property and a model.
 */
const specYaml = [
  'openapi: 3.1.0',
  'info: { title: Presence API, version: 1.0.0 }',
  'paths:',
  '  /cards:',
  '    get:',
  '      parameters:',
  '        - { name: limit, in: query, x-stainless-useDefault: true, schema: { type: integer, default: 10 } }',
  '        - { name: page-size, in: query, x-stainless-useDefault: true, schema: { type: integer, default: 5 } }',
  '        - { name: offset, in: query, schema: { type: integer, default: 7 } }',
  "      responses: { '204': { description: ok } }",
  '  /customers/{customer_id}/cards/{card_id}:',
  '    get:',
  '      parameters:',
  '        - { name: customer_id, in: path, required: true, schema: { type: string } }',
  '        - { name: card_id, in: path, required: true, schema: { type: string } }',
  '        - { name: limit, in: query, x-stainless-useDefault: true, schema: { type: integer, default: 10 } }',
  "      responses: { '204': { description: ok } }",
  '  /cards/search:',
  '    post:',
  '      parameters:',
  '        - { name: page, in: query, x-stainless-useDefault: true, schema: { type: integer, default: 1 } }',
  '      requestBody:',
  '        content:',
  '          application/json:',
  '            schema: { type: object, properties: { term: { type: string } } }',
  "      responses: { '204': { description: ok } }",
  '  /nullable:',
  '    get:',
  '      parameters:',
  '        - { name: limit, in: query, x-stainless-useDefault: true, schema: { type: [integer, "null"], default: 10 } }',
  "      responses: { '204': { description: ok } }",
  '  /legacy:',
  '    get:',
  '      parameters:',
  '        - { name: limit, in: query, x-stainless-useDefault: true, schema: { type: integer, default: ten } }',
  "      responses: { '204': { description: ok } }",
  '  /tokens:',
  '    post:',
  '      parameters:',
  '        - { name: api_version, in: query, required: true, schema: { type: string, enum: [v1], x-stainless-const: true } }',
  '      requestBody:',
  '        required: true',
  '        content:',
  '          application/json:',
  '            schema:',
  '              type: object',
  '              required: [kind, name]',
  '              properties:',
  '                kind: { type: string, enum: [token], x-stainless-const: true }',
  '                name: { type: string }',
  "      responses: { '204': { description: ok } }",
  '  /files:',
  '    post:',
  '      requestBody:',
  '        required: true',
  '        content:',
  '          application/json:',
  '            schema:',
  '              type: object',
  '              required: [type, data]',
  '              properties:',
  '                type: { type: string, const: base64 }',
  '                data: { type: string }',
  "      responses: { '204': { description: ok } }",
  '  /settings:',
  '    post:',
  '      parameters:',
  '        - name: filter',
  '          in: query',
  '          x-stainless-empty-object: true',
  "          schema: { $ref: '#/components/schemas/Settings' }",
  "      responses: { '204': { description: ok } }",
  '  /access:',
  '    post:',
  '      requestBody:',
  '        content:',
  '          application/json:',
  '            schema:',
  '              type: object',
  '              properties:',
  '                everyone: { type: object, additionalProperties: false, x-stainless-empty-object: true }',
  '      responses:',
  "        '200':",
  '          description: The rule.',
  '          content:',
  '            application/json:',
  "              schema: { $ref: '#/components/schemas/Rule' }",
  '  /accounts:',
  '    post:',
  '      requestBody:',
  '        content:',
  '          application/json:',
  '            schema:',
  '              type: object',
  '              required: [id, name]',
  '              properties:',
  '                id: { type: string, readOnly: true }',
  '                name: { type: string }',
  '                password: { type: string, writeOnly: true }',
  '      responses:',
  "        '200':",
  '          description: The account.',
  '          content:',
  '            application/json:',
  "              schema: { $ref: '#/components/schemas/Account' }",
  '  /status:',
  '    get:',
  '      responses:',
  "        '200':",
  '          description: The status.',
  '          content:',
  '            application/json:',
  '              schema:',
  '                type: object',
  '                required: [id, name, secret]',
  '                properties:',
  '                  id: { type: string, readOnly: true }',
  '                  name: { type: string }',
  '                  secret: { type: string, writeOnly: true }',
  '  /policies:',
  '    post:',
  '      requestBody:',
  '        content:',
  '          application/json:',
  '            schema:',
  '              type: object',
  '              required: [rule]',
  '              properties:',
  "                rule: { $ref: '#/components/schemas/EveryoneRule' }",
  '      responses:',
  "        '200':",
  '          description: The rule.',
  '          content:',
  '            application/json:',
  "              schema: { $ref: '#/components/schemas/EveryoneRule' }",
  '  /policy-drafts:',
  '    post:',
  '      requestBody:',
  '        required: true',
  '        content:',
  '          application/json:',
  '            schema:',
  '              allOf:',
  "                - { $ref: '#/components/schemas/EveryoneRule' }",
  '                - { type: object, properties: { note: { type: string } } }',
  "      responses: { '204': { description: ok } }",
  '  /labels:',
  '    post:',
  '      requestBody:',
  '        content:',
  '          application/json:',
  '            schema:',
  '              type: object',
  '              properties:',
  "                label: { $ref: '#/components/schemas/Label' }",
  "      responses: { '204': { description: ok } }",
  '  /teams:',
  '    post:',
  '      requestBody:',
  '        content:',
  '          application/json:',
  '            schema:',
  '              type: object',
  '              properties:',
  "                team: { $ref: '#/components/schemas/Team' }",
  "      responses: { '204': { description: ok } }",
  '  /badges:',
  '    get:',
  '      responses:',
  "        '200':",
  '          description: The badge.',
  '          content:',
  '            application/json:',
  "              schema: { $ref: '#/components/schemas/Badge' }",
  'components:',
  '  schemas:',
  '    Account:',
  '      type: object',
  '      required: [id, name, password, token, profile]',
  '      properties:',
  '        id: { type: string, readOnly: true }',
  '        name: { type: string }',
  '        password: { type: string, writeOnly: true }',
  '        token: { allOf: [{ type: string }, { writeOnly: true }] }',
  '        profile:',
  '          type: object',
  '          required: [nickname, ssn]',
  '          properties:',
  '            nickname: { type: string }',
  '            ssn: { type: string, writeOnly: true }',
  '    Settings:',
  '      type: object',
  '      properties:',
  '        theme: { type: string }',
  '    Marker: { type: object, additionalProperties: false, x-stainless-empty-object: true }',
  '    Rule:',
  '      type: object',
  '      properties:',
  '        everyone: { type: object, additionalProperties: false, x-stainless-empty-object: true }',
  '    EveryoneRule:',
  '      description: Matches everyone.',
  '      type: object',
  '      required: [id, group, secret]',
  '      properties:',
  '        id: { type: string, readOnly: true }',
  "        group: { $ref: '#/components/schemas/GroupRule' }",
  '        secret: { type: string, writeOnly: true }',
  '        meta:',
  '          type: object',
  '          required: [token]',
  '          properties:',
  '            token: { type: string, writeOnly: true }',
  '    GroupRule:',
  '      type: object',
  '      required: [id, name, pin]',
  '      properties:',
  '        id: { type: string, readOnly: true }',
  '        name: { type: string }',
  '        pin: { type: string, writeOnly: true }',
  '    Team:',
  '      type: object',
  '      required: [group]',
  '      properties:',
  "        group: { $ref: '#/components/schemas/GroupRule' }",
  '    Label:',
  '      type: object',
  '      required: [id, text]',
  '      properties:',
  '        id: { type: string, readOnly: true }',
  '        text: { type: string }',
  '        secret: { type: string, writeOnly: true }',
  '    Badge:',
  '      type: object',
  '      required: [id, title]',
  '      properties:',
  '        id: { type: string, readOnly: true }',
  '        title: { type: string }',
  '        pin: { type: string, writeOnly: true }',
].join('\n');

/** The config binding every method of the spec. */
const configLines = [
  'organization: { name: acme }',
  'environments: { production: https://api.acme.example }',
  'targets:',
  `  typescript: { package_name: ${packageName} }`,
  'resources:',
  '  cards:',
  '    methods:',
  '      list: get /cards',
  '      search: post /cards/search',
  '      retrieve: get /customers/{customer_id}/cards/{card_id}',
  '  nullable:',
  '    methods:',
  '      list: get /nullable',
  '  legacy:',
  '    methods:',
  '      list: get /legacy',
  '  tokens:',
  '    methods:',
  '      create: post /tokens',
  '  files:',
  '    methods:',
  '      create: post /files',
  '  accounts:',
  '    models: { account: Account }',
  '    methods:',
  '      create: post /accounts',
  '  status:',
  '    methods:',
  '      retrieve: get /status',
  '  preferences:',
  '    models: { settings: Settings }',
  '    methods:',
  '      update: post /settings',
  '  access:',
  '    models: { rule: Rule, marker: Marker }',
  '    methods:',
  '      create: post /access',
  '  policies:',
  '    models: { everyone_rule: EveryoneRule, group_rule: GroupRule }',
  '    methods:',
  '      create: post /policies',
  '      create_draft: post /policy-drafts',
  '  teams:',
  '    models: { team: Team }',
  '    methods:',
  '      create: post /teams',
  '  labels:',
  '    models: { label: Label }',
  '    methods:',
  '      create: post /labels',
  '  badges:',
  '    models: { badge: Badge }',
  '    methods:',
  '      retrieve: get /badges',
  '',
].join('\n');

/** A method of the generated client, called with positional arguments and a params object. */
type GeneratedMethod = (...args: unknown[]) => Promise<unknown>;

/** The generated client, as the wire tests reach its resources. */
interface IGeneratedClient {
  cards: { list: GeneratedMethod; search: GeneratedMethod; retrieve: GeneratedMethod };
  legacy: { list: GeneratedMethod };
  nullable: { list: GeneratedMethod };
  tokens: { create: GeneratedMethod };
  files: { create: GeneratedMethod };
}

/** The part of the generated `src/client.ts` the wire tests import. */
interface IGeneratedClientModule {
  Acme: new (options: { baseURL: string; maxRetries: number }) => IGeneratedClient;
}

/** One build of the spec: the SDK model and every finding. */
interface IPresenceBuild {
  model: ISdkModel;
  diagnostics: readonly IDiagnostic[];
}

beforeAll(async () => {
  await stubServer.start();
});

afterAll(async () => {
  await stubServer.stop();
  rmSync(temporaryDirectory, { recursive: true, force: true });
});

/** Builds the spec's SDK model through the real pipeline. */
async function buildModel(): Promise<IPresenceBuild> {
  const directory = mkdtempSync(join(temporaryDirectory, 'build-'));
  const specPath = join(directory, 'openapi.yml');
  const configPath = join(directory, 'stainless.yml');
  writeFileSync(specPath, specYaml);
  writeFileSync(configPath, configLines);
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
    throw new Error('the presence spec did not load');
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
  return { model, diagnostics: collector.list() };
}

/** Builds and writes the SDK, which must have no unwritable shape. */
async function writeSdk(): Promise<readonly IOutputFile[]> {
  const { model } = await buildModel();
  expect(typeScriptWriter.findUnwritableShapes(model)).toEqual([]);
  return typeScriptWriter.write(model, context);
}

/** Finds one output file's content by path. */
function contentOf(files: readonly IOutputFile[], path: string): string {
  const file = files.find((candidate) => candidate.path === path);
  if (file === undefined) {
    throw new Error(
      `${path} was not written: ${files.map(({ path: written }) => written).join(', ')}`,
    );
  }
  return file.content;
}

/** Writes the SDK and returns a client pointed at the stub server, which answers `{}`. */
async function startClient(): Promise<IGeneratedClient> {
  const files = await writeSdk();
  stubServer.reset(() => ({ body: {} }));
  const generated = await importGeneratedClient<IGeneratedClientModule>(files, temporaryDirectory);
  return new generated.Acme({ baseURL: stubServer.baseUrl, maxRetries: 0 });
}

describe('presence in TypeScript (F19, F8; M58)', () => {
  describe('empty objects', () => {
    it("an empty-object parameter $ref'ing Settings keeps Settings and is written", async () => {
      const files = await writeSdk();
      const settings = contentOf(files, 'src/resources/preferences.ts');

      expect(settings).toContain(
        'export interface PreferenceUpdateParams {\n  filter?: Settings;\n}',
      );
      expect(settings).toContain('export interface Settings {\n  theme?: string;\n}');
      expect(compileStrictly(files, temporaryDirectory, packageName)).toEqual({
        status: 0,
        output: '',
      });
    });

    it('writes a declared empty-object model as an empty interface of its own name', async () => {
      const files = await writeSdk();

      expect(contentOf(files, 'src/resources/access.ts')).toContain('export interface Marker {}');
      expect(compileStrictly(files, temporaryDirectory, packageName)).toEqual({
        status: 0,
        output: '',
      });
    });

    it('writes an empty object as a named empty interface, Params.Everyone and Rule.Everyone, not Record<string, never>', async () => {
      const files = await writeSdk();
      const access = contentOf(files, 'src/resources/access.ts');

      expect(access).toContain('everyone?: AccessCreateParams.Everyone;');
      expect(access).toContain(
        'export namespace AccessCreateParams {\n  export interface Everyone {}\n}',
      );
      expect(access).toContain('everyone?: Rule.Everyone;');
      expect(access).toContain('export namespace Rule {\n  export interface Everyone {}\n}');
      expect(access).not.toContain('Record<string, never>');
      expect(compileStrictly(files, temporaryDirectory, packageName)).toEqual({
        status: 0,
        output: '',
      });
    });
  });

  describe('readOnly and writeOnly in a one-sided declared model (F19; M2-Q40, D79)', () => {
    it('a declared model with required readOnly id writes id?: string', async () => {
      const files = await writeSdk();

      expect(contentOf(files, 'src/resources/accounts.ts')).toContain('  id?: string;');
    });

    it('writeOnly password in a declared model writes password?: string', async () => {
      const files = await writeSdk();
      const accounts = contentOf(files, 'src/resources/accounts.ts');

      expect(accounts.slice(accounts.indexOf('export interface Account {'))).toContain(
        '  password?: string;',
      );
    });

    it('keeps a required property that is neither readOnly nor writeOnly required', async () => {
      const files = await writeSdk();

      const accounts = contentOf(files, 'src/resources/accounts.ts');
      const account = accounts.slice(accounts.indexOf('export interface Account {'));

      expect(account).toContain('  name: string;');
      expect(account).toContain('  profile: Account.Profile;');
    });

    it('a writeOnly mark beside the type in allOf writes token?: string', async () => {
      const files = await writeSdk();
      const accounts = contentOf(files, 'src/resources/accounts.ts');

      expect(accounts.slice(accounts.indexOf('export interface Account {'))).toContain(
        '  token?: string;',
      );
    });

    it('writes a nested inline object of a declared model optional by the same rule', async () => {
      const files = await writeSdk();

      expect(contentOf(files, 'src/resources/accounts.ts')).toContain(
        'export interface Profile {\n    nickname: string;\n\n    ssn?: string;\n  }',
      );
    });

    it('an inline response type keeps readOnly required and drops writeOnly', async () => {
      const files = await writeSdk();
      const status = contentOf(files, 'src/resources/status.ts');

      expect(status).toContain(
        'export interface StatusRetrieveResponse {\n  id: string;\n\n  name: string;\n}',
      );
    });

    it('inline request types still drop readOnly fields', async () => {
      const files = await writeSdk();
      const accounts = contentOf(files, 'src/resources/accounts.ts');

      expect(accounts).toContain(
        'export interface AccountCreateParams {\n  name: string;\n\n  password?: string;\n}',
      );
      expect(compileStrictly(files, temporaryDirectory, packageName)).toEqual({
        status: 0,
        output: '',
      });
    });
  });

  describe('a declared model used in requests and responses (TS-2; M2-Q40 changed by OD-6)', () => {
    it('a model in body and response writes EveryoneRule and EveryoneRuleParam', async () => {
      const files = await writeSdk();
      const policies = contentOf(files, 'src/resources/policies.ts');

      expect(policies).toContain(
        [
          '/**',
          ' * Matches everyone.',
          ' */',
          'export interface EveryoneRule {',
          '  id: string;',
          '',
          '  group: GroupRule;',
          '',
          '  meta?: EveryoneRule.Meta;',
          '}',
          '',
          'export namespace EveryoneRule {',
          '  export interface Meta {',
          '    token?: string;',
          '  }',
          '}',
          '',
          '/**',
          ' * Matches everyone.',
          ' */',
          'export interface EveryoneRuleParam {',
          '  group: GroupRuleParam;',
          '',
          '  secret: string;',
          '',
          '  meta?: EveryoneRule.Meta;',
          '}',
        ].join('\n'),
      );
      expect(policies).toContain(
        'export interface PolicyCreateParams {\n  rule: EveryoneRuleParam;\n}',
      );
      expect(compileStrictly(files, temporaryDirectory, packageName)).toEqual({
        status: 0,
        output: '',
      });
    });

    it('a request-only model that holds no both-sided model is unchanged byte for byte', async () => {
      const files = await writeSdk();

      expect(contentOf(files, 'src/resources/labels.ts')).toBe(
        [
          '// File generated from our OpenAPI spec by stainlex 0.0.0-test.',
          '',
          "import { APIResource } from '../core/resource';",
          "import { APIPromise } from '../core/api-promise';",
          "import { RequestOptions } from '../internal/request-options';",
          '',
          'export class Labels extends APIResource {',
          '  create(body: LabelCreateParams | null | undefined = {}, options?: RequestOptions): APIPromise<void> {',
          "    return this._client.post('/labels', { body, ...options });",
          '  }',
          '}',
          '',
          'export interface Label {',
          '  id?: string;',
          '',
          '  text: string;',
          '',
          '  secret?: string;',
          '}',
          '',
          'export interface LabelCreateParams {',
          '  label?: Label;',
          '}',
          '',
          'export declare namespace Labels {',
          '  export { type Label as Label, type LabelCreateParams as LabelCreateParams };',
          '}',
          '',
        ].join('\n'),
      );
    });

    it('XParam refers to YParam for a nested both-sided model', async () => {
      const files = await writeSdk();
      const policies = contentOf(files, 'src/resources/policies.ts');

      expect(policies).toContain(
        [
          'export interface GroupRule {',
          '  id: string;',
          '',
          '  name: string;',
          '}',
          '',
          'export interface GroupRuleParam {',
          '  name: string;',
          '',
          '  pin: string;',
          '}',
        ].join('\n'),
      );
      expect(policies).toContain('  group: GroupRuleParam;');
    });

    it('readOnly id is absent from XParam and required in X', async () => {
      const files = await writeSdk();
      const policies = contentOf(files, 'src/resources/policies.ts');
      const param = policies.slice(
        policies.indexOf('export interface EveryoneRuleParam {'),
        policies.indexOf('export interface GroupRule {'),
      );

      expect(param).not.toContain(' id');
      expect(policies).toContain('export interface EveryoneRule {\n  id: string;');
    });

    it('a response-only model is unchanged byte for byte', async () => {
      const files = await writeSdk();

      expect(contentOf(files, 'src/resources/badges.ts')).toBe(
        [
          '// File generated from our OpenAPI spec by stainlex 0.0.0-test.',
          '',
          "import { APIResource } from '../core/resource';",
          "import { APIPromise } from '../core/api-promise';",
          "import { RequestOptions } from '../internal/request-options';",
          '',
          'export class Badges extends APIResource {',
          '  retrieve(options?: RequestOptions): APIPromise<Badge> {',
          "    return this._client.get('/badges', options);",
          '  }',
          '}',
          '',
          'export interface Badge {',
          '  id?: string;',
          '',
          '  title: string;',
          '',
          '  pin?: string;',
          '}',
          '',
          'export declare namespace Badges {',
          '  export { type Badge as Badge };',
          '}',
          '',
        ].join('\n'),
      );
    });

    it('a body composing a both-sided model extends its Param form and stays required', async () => {
      const files = await writeSdk();
      const policies = contentOf(files, 'src/resources/policies.ts');

      expect(policies).toContain(
        'export interface PolicyCreateDraftParams extends EveryoneRuleParam {\n  note?: string;\n}',
      );
      expect(policies).toContain('createDraft(body: PolicyCreateDraftParams, options?');
    });

    it('generated tests send the Param form: no readOnly field at any depth', async () => {
      const files = await writeSdk();

      expect(contentOf(files, 'tests/api-resources/policies.test.ts')).toContain(
        "rule: { group: { name: 'name', pin: 'pin' }, secret: 'secret' }",
      );
    });

    it("X's nested types keep the shared form, which both X and XParam name until XParam declares its own", async () => {
      const files = await writeSdk();
      const policies = contentOf(files, 'src/resources/policies.ts');

      expect(policies).toContain(
        'export namespace EveryoneRule {\n  export interface Meta {\n    token?: string;\n  }\n}',
      );
      expect(policies.match(/meta\?: EveryoneRule\.Meta;/g)).toHaveLength(2);
    });

    it('a request-only model holding a both-sided model names its Param form, imports it, and its generated test compiles (OD-58)', async () => {
      const files = await writeSdk();
      const teams = contentOf(files, 'src/resources/teams.ts');

      expect(teams).toContain('export interface Team {\n  group: GroupRuleParam;\n}');
      expect(teams).toContain("import type { GroupRuleParam } from './policies';");
      expect(contentOf(files, 'tests/api-resources/teams.test.ts')).toContain(
        "team: { group: { name: 'name', pin: 'pin' } }",
      );
      expect(compileStrictly(files, temporaryDirectory, packageName)).toEqual({
        status: 0,
        output: '',
      });
    });
  });

  describe('sent defaults', () => {
    it('useDefault limit 10 sends limit=10 when omitted', async () => {
      const client = await startClient();

      await client.cards.list();

      expect(stubServer.received).toEqual([
        { method: 'GET', url: '/cards?limit=10&page-size=5', body: null },
      ]);
    });

    it('sends the value the caller passes instead of the default', async () => {
      const client = await startClient();

      await client.cards.list({ limit: 25, 'page-size': 2 });

      expect(stubServer.received).toEqual([
        { method: 'GET', url: '/cards?limit=25&page-size=2', body: null },
      ]);
    });

    it('sends a default beside a path field, from the rest of the params', async () => {
      const client = await startClient();

      await client.cards.retrieve('k1', { customer_id: 'c1' });

      expect(stubServer.received).toEqual([
        { method: 'GET', url: '/customers/c1/cards/k1?limit=10', body: null },
      ]);
    });

    it('sends a default beside a body, and the body fields only in the body', async () => {
      const client = await startClient();

      await client.cards.search({ term: 'visa' });

      expect(stubServer.received).toEqual([
        { method: 'POST', url: '/cards/search?page=1', body: { term: 'visa' } },
      ]);
    });

    it('sends an explicit null instead of the default, and the default for undefined', async () => {
      const client = await startClient();

      await client.nullable.list({ limit: null });
      await client.nullable.list({ limit: undefined });
      await client.nullable.list();

      expect(stubServer.received.map(({ url }) => url)).toEqual([
        '/nullable?limit=',
        '/nullable?limit=10',
        '/nullable?limit=10',
      ]);
    });

    it("useDefault with default 'ten' on an integer is OAS/InvalidDefault and sends nothing", async () => {
      const { diagnostics } = await buildModel();
      const client = await startClient();

      await client.legacy.list();

      expect(
        diagnostics
          .filter(({ code }) => code === 'OAS/InvalidDefault')
          .map(({ severity, location }) => [severity, location.spec?.jsonPointer]),
      ).toEqual([[DiagnosticSeverity.note, '/paths/~1legacy/get/parameters/0/schema/default']]);
      expect(stubServer.received).toEqual([{ method: 'GET', url: '/legacy', body: null }]);
    });

    it('writes the defaults into the request and compiles for a plain strict consumer', async () => {
      const files = await writeSdk();

      expect(contentOf(files, 'src/resources/cards.ts')).toContain(
        'limit: query?.limit === undefined ? 10 : query.limit,',
      );
      expect(contentOf(files, 'src/resources/cards.ts')).toContain(
        "'page-size': query?.['page-size'] === undefined ? 5 : query['page-size'],",
      );
      expect(compileStrictly(files, temporaryDirectory, packageName)).toEqual({
        status: 0,
        output: '',
      });
    });
  });

  describe('constants', () => {
    it('a required x-stainless-const parameter is filled and not in the signature', async () => {
      const files = await writeSdk();
      const tokens = contentOf(files, 'src/resources/tokens.ts');

      expect(tokens).toContain('export interface TokenCreateParams {\n  name: string;\n}');
      expect(tokens).toContain(
        "query: { api_version: 'v1' },\n      body: { ...body, kind: 'token' },",
      );
      expect(compileStrictly(files, temporaryDirectory, packageName)).toEqual({
        status: 0,
        output: '',
      });
    });

    it('sends the filled constants on the wire', async () => {
      const client = await startClient();

      await client.tokens.create({ name: 'primary' });

      expect(stubServer.received).toEqual([
        { method: 'POST', url: '/tokens?api_version=v1', body: { name: 'primary', kind: 'token' } },
      ]);
    });

    it('a required 3.1 const is a required literal field', async () => {
      const files = await writeSdk();

      expect(contentOf(files, 'src/resources/files.ts')).toContain(
        "export interface FileCreateParams {\n  type: 'base64';\n\n  data: string;\n}",
      );
      expect(contentOf(files, 'tests/api-resources/files.test.ts')).toContain(
        "client.files.create({ type: 'base64', data: 'data' })",
      );
      expect(compileStrictly(files, temporaryDirectory, packageName)).toEqual({
        status: 0,
        output: '',
      });
    });

    it('sends the literal the caller passes for a 3.1 const', async () => {
      const client = await startClient();

      await client.files.create({ data: 'abc', type: 'base64' });

      expect(stubServer.received).toEqual([
        { method: 'POST', url: '/files', body: { data: 'abc', type: 'base64' } },
      ]);
    });
  });
});
