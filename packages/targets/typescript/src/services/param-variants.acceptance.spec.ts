import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { createConfigModule } from '@stainlex/config';
import { DiagnosticCollector, diagnosticCatalogue } from '@stainlex/diagnostics';
import { createOpenapiModule, NodeRemoteDocumentFetcher } from '@stainlex/openapi';
import { createSdkModelModule } from '@stainlex/sdk-model';
import { createSourcePositionsModule } from '@stainlex/source-positions';
import type { IOutputFile } from '@stainlex/writer-kit';
import { afterAll, describe, expect, it } from 'vitest';

import { createTypescriptModule } from '../typescript.module.js';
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
const temporaryDirectory = mkdtempSync(join(tmpdir(), 'stainlex-param-variants-'));

/** The package name the generated tests import, which the strict compile maps to the SDK's entry. */
const packageName = 'acme';

/**
 * A spec whose models are used in requests, responses or both (TS-2; M2-Q40 as changed by OD-6):
 * `EveryoneRule` and `GroupRule` on both sides, with `readOnly` and `writeOnly` fields, a nested
 * inline object and a `param_model` field; `Label` and `Team` in requests only; `Badge` in a
 * response only.
 */
const specYaml = [
  'openapi: 3.1.0',
  'info: { title: Param Variants API, version: 1.0.0 }',
  'paths:',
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
  "        tag: { $ref: '#/components/schemas/Tag' }",
  '    Tag:',
  '      type: object',
  '      required: [label]',
  '      properties:',
  '        label: { type: string }',
  '    TagInput:',
  '      type: object',
  '      required: [label, color]',
  '      properties:',
  '        label: { type: string }',
  '        color: { type: string }',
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
  '  policies:',
  '    models:',
  '      everyone_rule: EveryoneRule',
  '      group_rule: GroupRule',
  "      tag: { openapi_uri: '#/components/schemas/Tag', param_model: policies.tag_input }",
  '      tag_input: TagInput',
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

afterAll(() => {
  rmSync(temporaryDirectory, { recursive: true, force: true });
});

/** Builds the spec's SDK model through the real pipeline, and writes the SDK, which must have no unwritable shape. */
async function writeSdk(): Promise<readonly IOutputFile[]> {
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
    throw new Error('the param variants spec did not load');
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
        '',
        '  tag?: Tag;',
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
        '',
        '  tag?: Tag;',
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

  it('XParam names a param_model model as itself, not as its params model, as a request-only model does (review M-1)', async () => {
    const files = await writeSdk();
    const policies = contentOf(files, 'src/resources/policies.ts');
    const param = policies.slice(
      policies.indexOf('export interface EveryoneRuleParam {'),
      policies.indexOf('export interface GroupRule {'),
    );

    expect(param).toContain('  tag?: Tag;');
    expect(param).not.toContain('TagInput');
    expect(compileStrictly(files, temporaryDirectory, packageName)).toEqual({
      status: 0,
      output: '',
    });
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
