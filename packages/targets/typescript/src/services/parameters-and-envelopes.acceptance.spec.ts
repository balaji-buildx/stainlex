import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { createConfigModule } from '@stainlex/config';
import { DiagnosticCollector, diagnosticCatalogue } from '@stainlex/diagnostics';
import { createOpenapiModule } from '@stainlex/openapi';
import { createSdkModelModule, type ISdkModel } from '@stainlex/sdk-model';
import { createSourcePositionsModule } from '@stainlex/source-positions';
import { type IOutputFile, UnwritableSdkModelException } from '@stainlex/writer-kit';
import { afterAll, describe, expect, it } from 'vitest';

import { createTypescriptModule } from '../typescript.module.js';
import { compileStrictly } from './typescript-compile.spec-support.js';

const context = { generatorVersion: '0.0.0-test' };
const { yamlSourceService } = createSourcePositionsModule();
const configModule = createConfigModule(yamlSourceService);
const openapiModule = createOpenapiModule(yamlSourceService);
const { sdkModelBuilderService } = createSdkModelModule(openapiModule, configModule);
const { typeScriptWriter } = createTypescriptModule();
const temporaryDirectory = mkdtempSync(join(tmpdir(), 'stainlex-parameters-envelopes-'));

/** A spec with an enveloped account, a soft-required query parameter and an array body. */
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
  '      parameters:',
  '        - { name: limit, in: query, schema: { type: integer }, x-stainless-soft-required: true }',
  '      responses:',
  "        '200':",
  '          description: The accounts, in an envelope.',
  '          content:',
  '            application/json:',
  '              schema:',
  '                type: object',
  '                properties:',
  '                  data:',
  '                    type: array',
  '                    items:',
  '                      type: object',
  '                      properties:',
  '                        id: { type: string }',
  '  /accounts/batch:',
  '    post:',
  '      requestBody:',
  '        required: true',
  '        content:',
  '          application/json:',
  '            schema: { type: array, items: { type: string } }',
  "      responses: { '204': { description: ok } }",
  'components:',
  '  schemas:',
  '    Account:',
  '      type: object',
  '      properties:',
  '        id: { type: string }',
].join('\n');

afterAll(() => {
  rmSync(temporaryDirectory, { recursive: true, force: true });
});

/**
 * Builds the spec's SDK model through the real pipeline, with `unwrap_response_fields: [data]`.
 *
 * @param methodLines - the lines under `resources.accounts.methods:`, indented six spaces.
 * @returns the SDK model.
 */
async function buildModel(methodLines: readonly string[]): Promise<ISdkModel> {
  const directory = mkdtempSync(join(temporaryDirectory, 'build-'));
  const specPath = join(directory, 'openapi.yml');
  const configPath = join(directory, 'stainless.yml');
  writeFileSync(specPath, specYaml);
  writeFileSync(
    configPath,
    [
      'organization: { name: acme }',
      'environments: { production: https://api.acme.example }',
      'settings:',
      '  unwrap_response_fields: [data]',
      'targets:',
      '  typescript: { package_name: acme }',
      'resources:',
      '  accounts:',
      '    models: { account: Account }',
      '    methods:',
      ...methodLines,
      '',
    ].join('\n'),
  );
  const collector = new DiagnosticCollector(diagnosticCatalogue);
  const configDocument = configModule.configLoaderService.load(configPath, collector);
  const config = configModule.configValidationService.validate(configDocument, collector);
  const spec = await openapiModule.specLoaderService.load(
    { specPaths: [specPath], allowRemoteRefs: false, transforms: [], configPositions: null },
    collector,
  );
  if (config === null || spec === null) {
    throw new Error('the envelope spec did not load');
  }
  return sdkModelBuilderService.build(
    {
      spec,
      configDocument,
      config,
      editions: configModule.editionService.resolve(config, collector, configDocument.positions),
      extensionScanTargets: { enabledTargets: ['typescript'], generatedTargets: ['typescript'] },
    },
    collector,
  );
}

/** Finds one output file's content by path. */
function contentOf(files: readonly IOutputFile[], path: string): string {
  const file = files.find((candidate) => candidate.path === path);
  if (file === undefined) {
    throw new Error(`${path} was not written`);
  }
  return file.content;
}

describe('parameters and envelopes in TypeScript (F6)', () => {
  it('f6-acceptance-5: unwrap_response_fields [data] makes retrieve return Account, and the SDK compiles', async () => {
    const model = await buildModel([
      '      retrieve: get /accounts/{id}',
      '      list: { endpoint: get /accounts, unwrap_response: data }',
    ]);
    const files = await typeScriptWriter.write(model, context);
    const accounts = contentOf(files, 'src/resources/accounts.ts');

    expect(accounts).toContain(
      'retrieve(id: string, options?: RequestOptions): APIPromise<Account> {',
    );
    expect(accounts).toMatch(
      /return this\._client\n {6}\.get<\{ data: Account \}>\(`\/accounts\/\$\{encodeURIComponent\(id\)\}`, options\)\n {6}\._thenUnwrap\(\(obj\) => obj\.data\);/,
    );
    expect(accounts).toContain(
      "      .get<{ data: AccountListResponse }>('/accounts', { query, ...options })\n      ._thenUnwrap((obj) => obj.data);",
    );
    expect(accounts).toContain('export type AccountListResponse = Array<Account>;');
    expect(compileStrictly(files, temporaryDirectory)).toEqual({ status: 0, output: '' });
  });

  it('writes a soft-required parameter as required in the signature and in the generated test', async () => {
    const model = await buildModel(['      list: get /accounts']);
    const files = await typeScriptWriter.write(model, context);
    const accounts = contentOf(files, 'src/resources/accounts.ts');

    expect(accounts).toContain(
      'list(query: AccountListParams, options?: RequestOptions): APIPromise<AccountListResponse> {',
    );
    expect(accounts).toMatch(/export interface AccountListParams \{\n {2}limit: number;\n\}/);
    expect(contentOf(files, 'tests/api-resources/accounts.test.ts')).toContain(
      'client.accounts.list({ limit: 0 })',
    );
    expect(compileStrictly(files, temporaryDirectory)).toEqual({ status: 0, output: '' });
  });

  it('refuses a body that is not an object, and a positional parameter outside the path (F19)', async () => {
    const batchModel = await buildModel(['      batch: post /accounts/batch']);
    const queryModel = await buildModel([
      '      list: { endpoint: get /accounts, positional_params: [limit] }',
    ]);

    await expect(typeScriptWriter.write(batchModel, context)).rejects.toThrow(
      /request body that is not an object/,
    );
    await expect(typeScriptWriter.write(queryModel, context)).rejects.toBeInstanceOf(
      UnwritableSdkModelException,
    );
  });
});
