import { copyFileSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { createConfigModule } from '@stainlex/config';
import { DiagnosticCollector, diagnosticCatalogue } from '@stainlex/diagnostics';
import { createOpenapiModule, NodeRemoteDocumentFetcher } from '@stainlex/openapi';
import {
  createSdkModelModule,
  type IMethodModel,
  type ISdkModel,
  type ISecuritySchemeModel,
  type TypeReference,
  ParameterLocation,
  SecuritySchemeKind,
  TypeReferenceKind,
  UnmodelledShapeKind,
} from '@stainlex/sdk-model';
import { createSourcePositionsModule } from '@stainlex/source-positions';
import {
  TargetCheckStep,
  type IOutputFile,
  type IUnwritableShape,
  UnwritableShapeKind,
} from '@stainlex/writer-kit';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { typeNestingLimit } from '../constants/type-nesting-limit.constant.js';
import { replaceOnce } from '../../../../../test/support/replace-once.mjs';
import { createTypescriptModule } from '../typescript.module.js';

const fixtureDirectory = fileURLToPath(
  new URL('../../../../../test/fixtures/acme/m0/', import.meta.url),
);
const context = { generatorVersion: '0.0.0-test' };
/** The 300-level fixture runs the whole spec stage on a large nested schema, which takes seconds. */
const deepBuildTimeoutMs = 30_000;

/**
 * Describes a second scheme: an API key in the header `X-Admin-Key`, so it writes a header of its
 * own beside a bearer scheme's `Authorization`.
 *
 * @param scheme - the scheme to copy the spec pointer from.
 * @returns the API-key scheme `AdminAuth`.
 */
function toAdminKeyScheme(scheme: ISecuritySchemeModel): ISecuritySchemeModel {
  return {
    ...scheme,
    name: 'AdminAuth',
    kind: SecuritySchemeKind.apiKey,
    apiKeyName: 'X-Admin-Key',
    apiKeyLocation: ParameterLocation.header,
  };
}
const deepFixtureDirectory = mkdtempSync(join(tmpdir(), 'stainlex-deep-nesting-'));

afterAll(() => {
  rmSync(deepFixtureDirectory, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
});

/**
 * Builds the SDK model of the acme M0 fixture through the real pipeline, so the writer is tested
 * against the wire names, positional flags and params type names the SDK model really produces.
 *
 * @param directory - the fixture's directory, holding `openapi.yml` and `stainless.yml`.
 * @returns the fixture's SDK model.
 */
async function buildFixtureModel(directory: string = fixtureDirectory): Promise<ISdkModel> {
  const { yamlSourceService } = createSourcePositionsModule();
  const configModule = createConfigModule(yamlSourceService);
  const openapiModule = createOpenapiModule(yamlSourceService, new NodeRemoteDocumentFetcher(null));
  const { sdkModelBuilderService } = createSdkModelModule(openapiModule, configModule);
  const collector = new DiagnosticCollector(diagnosticCatalogue);
  const configDocument = configModule.configLoaderService.load(
    join(directory, 'stainless.yml'),
    collector,
  );
  const config = configModule.configValidationService.validate(configDocument, collector);
  const spec = await openapiModule.specLoaderService.load(
    {
      specPaths: [join(directory, 'openapi.yml')],
      allowRemoteRefs: false,
      readPaths: [],
      transforms: [],
      configPositions: null,
    },
    collector,
  );
  if (config === null || spec === null) {
    throw new Error('the acme M0 fixture did not load');
  }
  return sdkModelBuilderService.build(
    {
      spec,
      configDocument,
      config,
      editions: configModule.editionService.resolve(config, collector, configDocument.positions),
      extensionScanTargets: { enabledTargets: [], generatedTargets: [] },
      reservedTypeNames: [],
    },
    collector,
  );
}

/**
 * Builds the acme M0 fixture with an object property nested `depth` levels deep in the `Account`
 * model, each level an inline object the writer declares as a nested type.
 *
 * @param depth - how many object levels to nest.
 * @returns the variant's SDK model.
 */
async function buildDeeplyNestedModel(depth: number): Promise<ISdkModel> {
  const levels = Array.from({ length: depth }, (_, level) => {
    const indent = ' '.repeat(8 + level * 4);
    return [`${indent}level${String(level)}:`, `${indent}  type: object`, `${indent}  properties:`];
  });
  const leafIndent = ' '.repeat(8 + depth * 4);
  const nested = [...levels.flat(), `${leafIndent}leaf:`, `${leafIndent}  type: string`];
  const spec = replaceOnce(
    readFileSync(join(fixtureDirectory, 'openapi.yml'), 'utf8'),
    '          nullable: true\n',
    ['          nullable: true', ...nested, ''].join('\n'),
  );
  const directory = mkdtempSync(join(deepFixtureDirectory, `depth-${String(depth)}-`));
  writeFileSync(join(directory, 'openapi.yml'), spec);
  copyFileSync(join(fixtureDirectory, 'stainless.yml'), join(directory, 'stainless.yml'));
  return buildFixtureModel(directory);
}

/**
 * Finds one output file by path.
 *
 * @param files - the writer's output.
 * @param path - the POSIX path to find.
 * @returns the file's content.
 */
function contentOf(files: readonly IOutputFile[], path: string): string {
  const file = files.find((candidate) => candidate.path === path);
  if (file === undefined) {
    throw new Error(`${path} was not written`);
  }
  return file.content;
}

/**
 * Builds a map whose values have a type.
 *
 * @param valueType - the values' type.
 * @returns the map: an object with no properties and that type for its extra properties.
 */
function mapOf(valueType: TypeReference): TypeReference {
  return {
    kind: TypeReferenceKind.object,
    properties: [],
    additionalProperties: valueType,
    composedModels: [],
    unmergedTypes: [],
    isNullable: false,
    isEmptyObject: false,
    nestedName: null,
    namingOverrides: [],
    hasArraySuffix: false,
  };
}

describe('TypeScriptWriter', () => {
  const { typeScriptWriter } = createTypescriptModule();
  let model: ISdkModel;
  let files: readonly IOutputFile[];

  beforeAll(async () => {
    model = await buildFixtureModel();
    files = await typeScriptWriter.write(model, context);
  });

  it('answers to the typescript target', () => {
    expect(typeScriptWriter.target).toBe('typescript');
  });

  it('declares tsc as the lint step and jest as the test step, as package bin specifiers', () => {
    expect(typeScriptWriter.checkCommands).toEqual([
      {
        step: TargetCheckStep.lint,
        command: 'typescript/bin/tsc',
        args: ['--noEmit', '-p', 'tsconfig.json'],
      },
      { step: TargetCheckStep.test, command: 'jest/bin/jest.js', args: ['--ci'] },
    ]);
  });

  it('writes exactly: src/client.ts, src/core/api-promise.ts, src/core/error.ts, src/core/resource.ts, src/index.ts, src/internal/base64.ts, src/internal/env.ts, src/internal/headers.ts, src/internal/request-options.ts, src/internal/retry.ts, src/resources/accounts.ts, src/resources/index.ts, tests/api-resources/accounts.test.ts', () => {
    expect(files.map((file) => file.path).sort()).toEqual([
      'src/client.ts',
      'src/core/api-promise.ts',
      'src/core/error.ts',
      'src/core/resource.ts',
      'src/index.ts',
      'src/internal/base64.ts',
      'src/internal/env.ts',
      'src/internal/headers.ts',
      'src/internal/request-options.ts',
      'src/internal/retry.ts',
      'src/resources/accounts.ts',
      'src/resources/index.ts',
      'tests/api-resources/accounts.test.ts',
    ]);
  });

  it('client.ts declares export class Acme with baseURL default https://api.acme.example', () => {
    const client = contentOf(files, 'src/client.ts');

    expect(client).toContain('export class Acme {');
    expect(client).toContain("production: 'https://api.acme.example'");
    expect(client).toContain("readEnv('ACME_BASE_URL')");
  });

  it('client.ts reads ACME_API_KEY, names it when missing, and sends it as a bearer token', () => {
    const client = contentOf(files, 'src/client.ts');

    expect(client).toContain("apiKey = readEnv('ACME_API_KEY')");
    expect(client).toContain('The ACME_API_KEY environment variable is missing or empty');
    expect(client).toMatch(/Authorization: `Bearer \$\{this\.apiKey\}`/);
  });

  it('client.ts bakes the retry policy and timeout from the SDK model', () => {
    const client = contentOf(files, 'src/client.ts');

    expect(client).toContain('static DEFAULT_TIMEOUT = 60000;');
    expect(client).toContain('this.maxRetries = opts.maxRetries ?? 2;');
    expect(client).toContain('initialRetryDelayMs: 500');
    expect(client).toContain('maxRetryDelayMs: 8000');
  });

  it('accounts.ts declares retrieve(accountID: string, options?: RequestOptions)', () => {
    const accounts = contentOf(files, 'src/resources/accounts.ts');

    expect(accounts).toContain(
      'retrieve(accountID: string, options?: RequestOptions): APIPromise<Account> {',
    );
    expect(accounts).toMatch(/`\/accounts\/\$\{encodeURIComponent\(accountID\)\}`/);
  });

  it('accounts.ts declares create(body: AccountCreateParams, options?: RequestOptions)', () => {
    const accounts = contentOf(files, 'src/resources/accounts.ts');

    expect(accounts).toContain(
      'create(body: AccountCreateParams, options?: RequestOptions): APIPromise<Account> {',
    );
    expect(accounts).toContain("this._client.post('/accounts', { body, ...options })");
  });

  it('accounts.ts declares the models with wire-cased properties and nullability', () => {
    const accounts = contentOf(files, 'src/resources/accounts.ts');

    expect(accounts).toMatch(
      /export interface Account \{\n\s+id: string;\n\n\s+name: string;\n\n\s+nickname: string \| null;\n\}/,
    );
    expect(accounts).toMatch(
      /export interface AccountCreateParams \{\n\s+name: string;\n\n\s+nickname\?: string;\n\}/,
    );
  });

  it('roots the error hierarchy at AcmeError and leaves no runtime placeholder behind', () => {
    expect(contentOf(files, 'src/core/error.ts')).toContain('export class AcmeError extends Error');
    expect(contentOf(files, 'src/core/resource.ts')).toContain(
      "import type { Acme } from '../client';",
    );
    expect(contentOf(files, 'src/index.ts')).toContain('AcmeError,');
    expect(contentOf(files, 'src/index.ts')).toContain(
      "export { APIPromise } from './core/api-promise';",
    );
  });

  it('ships no text about how the SDK was generated: no placeholder and no target writer', () => {
    for (const file of files) {
      expect(file.content, file.path).not.toMatch(
        /target writer|StainlexClient|StainlexError|placeholder/i,
      );
    }
  });

  it('stamps every file with the generator version', () => {
    for (const file of files) {
      expect(file.content.split('\n')[0], file.path).toBe(
        '// File generated from our OpenAPI spec by stainlex 0.0.0-test.',
      );
    }
  });

  it('no import specifier in any output file contains a backslash', () => {
    const specifiers = files.flatMap((file) =>
      [...file.content.matchAll(/\bfrom\s+'([^']*)'/g)].map((match) => match[1] ?? ''),
    );

    expect(specifiers.length).toBeGreaterThan(0);
    expect(specifiers.filter((specifier) => specifier.includes('\\'))).toEqual([]);
  });

  it('writes byte-identical output on a second run', async () => {
    expect(await typeScriptWriter.write(model, context)).toEqual(files);
  });

  it('finds nothing to refuse in the acme M0 fixture', () => {
    expect(typeScriptWriter.findUnwritableShapes(model)).toEqual([]);
  });

  /**
   * Lists the shapes the writer finds in a variant of the fixture's model.
   *
   * @param variant - the model to search.
   * @returns each shape's kind, pointer, owner and description.
   */
  function findShapes(variant: ISdkModel): readonly IUnwritableShape[] {
    return typeScriptWriter.findUnwritableShapes(variant);
  }

  /** The fixture's model with every method of `accounts` changed by `change`. */
  function withMethods(change: (method: IMethodModel) => IMethodModel): ISdkModel {
    return {
      ...model,
      resources: model.resources.map((resource) => ({
        ...resource,
        methods: resource.methods.map(change),
      })),
    };
  }

  it(
    'refuses a model nested 300 levels deep, which would exhaust the formatter, located at the model',
    async () => {
      const deepModel = await buildDeeplyNestedModel(300);

      expect(findShapes(deepModel)).toEqual([
        {
          kind: UnwritableShapeKind.nestingDepth,
          specPointer: '/components/schemas/Account',
          configKeyPath: null,
          owner: 'F21 (M2)',
          description: `model Account: types nested 301 levels deep, deeper than the ${String(typeNestingLimit)} levels it formats`,
        },
      ]);
    },
    deepBuildTimeoutMs,
  );

  it('writes a model nested exactly to the limit', async () => {
    const limitModel = await buildDeeplyNestedModel(typeNestingLimit - 1);

    expect(findShapes(limitModel)).toEqual([]);
  });

  it('refuses a map response whose values nest past the limit, as build would fail to format it', () => {
    const leafType = model.models[0]?.properties[0]?.type;
    if (leafType === undefined) {
      throw new Error('the acme Account model has no property');
    }
    const mapResponse = Array.from({ length: 300 }).reduce<TypeReference>(
      (valueType) => mapOf(valueType),
      leafType,
    );
    const mapModel = withMethods((method) =>
      method.name === 'retrieve'
        ? { ...method, responseType: mapResponse, responseTypeName: null }
        : method,
    );

    expect(findShapes(mapModel)).toEqual([
      expect.objectContaining({
        kind: UnwritableShapeKind.nestingDepth,
        description: `the response of method accounts.retrieve: types nested 300 levels deep, deeper than the ${String(typeNestingLimit)} levels it formats`,
      }),
    ]);
  });

  it('lists a security scheme it cannot write rather than dropping the credential', () => {
    const oauth2Model: ISdkModel = {
      ...model,
      client: {
        ...model.client,
        securitySchemes: model.client.securitySchemes.map((scheme) => ({
          ...scheme,
          kind: SecuritySchemeKind.oauth2,
        })),
      },
    };

    expect(findShapes(oauth2Model)).toEqual([
      {
        kind: UnwritableShapeKind.securityScheme,
        specPointer: '/components/securitySchemes/BearerAuth',
        configKeyPath: null,
        owner: 'F11 (M2)',
        description:
          'security scheme BearerAuth: oauth2 credentials; only bearer, basic and header API-key credentials are written',
      },
    ]);
  });

  it('lists a header parameter rather than dropping it, located at its operation', () => {
    const headerModel = withMethods((method) => ({
      ...method,
      parameters: method.parameters.map((parameter) => ({
        ...parameter,
        location: parameter.isPositional ? parameter.location : ParameterLocation.header,
      })),
    }));

    expect(findShapes(headerModel)).toEqual([
      {
        kind: UnwritableShapeKind.paramsLocation,
        specPointer: '/paths/~1accounts/post',
        configKeyPath: null,
        owner: 'F19 (M1b)',
        description: 'method accounts.create: params sent in header',
      },
    ]);
  });

  it('lists a request body that is not JSON rather than writing the method without it', () => {
    const multipartModel = withMethods((method) => ({
      ...method,
      requestMediaType: method.name === 'create' ? 'multipart/form-data' : null,
    }));

    expect(findShapes(multipartModel)).toEqual([
      expect.objectContaining({
        kind: UnwritableShapeKind.nonJsonRequestBody,
        description: 'method accounts.create: request body sent as multipart/form-data',
      }),
    ]);
  });

  it('lists a success response that is not JSON rather than typing it void', () => {
    const binaryModel = withMethods((method) => ({
      ...method,
      responseType: method.name === 'retrieve' ? null : method.responseType,
      responseMediaType:
        method.name === 'retrieve' ? 'application/octet-stream' : method.responseMediaType,
    }));

    expect(findShapes(binaryModel)).toEqual([
      expect.objectContaining({
        kind: UnwritableShapeKind.nonJsonResponse,
        specPointer: '/paths/~1accounts~1{account_id}/get',
        description: 'method accounts.retrieve: success response sent as application/octet-stream',
      }),
    ]);
  });

  it('reads application/vnd.api+json; charset=UTF-8 as JSON, so it lists nothing', () => {
    const vendorJsonModel = withMethods((method) => ({
      ...method,
      requestMediaType:
        method.requestMediaType === null ? null : 'application/vnd.api+json; charset=UTF-8',
      responseMediaType: 'Application/JSON; charset=utf-8',
    }));

    expect(findShapes(vendorJsonModel)).toEqual([]);
  });

  it('lists a non-JSON body and a header parameter of one method, each once', () => {
    const headerAndMultipartModel = withMethods((method) => ({
      ...method,
      requestMediaType: method.name === 'create' ? 'multipart/form-data' : null,
      parameters: method.parameters.map((parameter) => ({
        ...parameter,
        location: parameter.isPositional ? parameter.location : ParameterLocation.header,
      })),
    }));

    expect(findShapes(headerAndMultipartModel).map(({ kind }) => kind)).toEqual([
      UnwritableShapeKind.nonJsonRequestBody,
      UnwritableShapeKind.paramsLocation,
    ]);
  });

  it('lists a JSON body with no named fields at its request body rather than writing the method without it', () => {
    const unmodelledModel = withMethods((method) => ({
      ...method,
      unmodelledShapes:
        method.name === 'create'
          ? [
              {
                kind: UnmodelledShapeKind.jsonBodyWithoutFields,
                specPointer: '/paths/~1accounts/post/requestBody',
              },
            ]
          : [],
    }));

    expect(findShapes(unmodelledModel)).toEqual([
      expect.objectContaining({
        kind: UnwritableShapeKind.jsonBodyWithoutFields,
        specPointer: '/paths/~1accounts/post/requestBody',
        owner: 'F19 (M1b)',
      }),
    ]);
  });

  it('lists a dangling or looping $ref at the $ref rather than writing the method without it (triage #37)', () => {
    const unresolvedModel = withMethods((method) => ({
      ...method,
      unmodelledShapes:
        method.name === 'retrieve'
          ? [
              {
                kind: UnmodelledShapeKind.unresolvedReference,
                specPointer: '/paths/~1accounts~1{account_id}/get/parameters/1',
              },
            ]
          : [],
    }));

    expect(findShapes(unresolvedModel)).toEqual([
      expect.objectContaining({
        kind: UnwritableShapeKind.unresolvedReference,
        specPointer: '/paths/~1accounts~1{account_id}/get/parameters/1',
        owner: 'F1 (M1b)',
      }),
    ]);
  });

  it('refuses to write a model with an unwritable shape: an internal guard that exits 1', async () => {
    const oauth2Model: ISdkModel = {
      ...model,
      client: {
        ...model.client,
        securitySchemes: model.client.securitySchemes.map((scheme) => ({
          ...scheme,
          kind: SecuritySchemeKind.oauth2,
        })),
      },
    };

    const writing = typeScriptWriter.write(oauth2Model, context);

    await expect(writing).rejects.toMatchObject({
      code: 'unwritableSdkModel',
      exitCode: 1,
      target: 'typescript',
    });
    await expect(writing).rejects.toThrow('security scheme BearerAuth: oauth2 credentials');
  });

  it('lists two security schemes under per-endpoint security rather than sending every credential', () => {
    const [scheme] = model.client.securitySchemes;
    const [option] = model.client.options;
    if (scheme === undefined || option === undefined) {
      throw new Error('the acme M0 fixture has a bearer scheme and its option');
    }
    const twoSchemeModel: ISdkModel = {
      ...model,
      client: {
        ...model.client,
        options: [
          ...model.client.options,
          { ...option, name: 'admin_key', securitySchemeName: 'AdminAuth' },
        ],
        securitySchemes: [scheme, toAdminKeyScheme(scheme)],
        isPerEndpointSecurity: true,
      },
    };

    expect(findShapes(twoSchemeModel)).toEqual([
      expect.objectContaining({
        kind: UnwritableShapeKind.multipleSecuritySchemes,
        owner: 'F11 (M2)',
        description:
          'client Acme: 2 security schemes under per-endpoint security, which sends each operation only the credentials its own security lists',
      }),
    ]);
  });

  it('lists params that have no params type name rather than typing them never', () => {
    const unnamedParamsModel = withMethods((method) => ({ ...method, paramsTypeName: null }));

    expect(findShapes(unnamedParamsModel)).toEqual([
      expect.objectContaining({
        kind: UnwritableShapeKind.unnamedParams,
        description: 'method accounts.create: non-positional parameters without a params type name',
      }),
    ]);
  });

  it('lists a reference the SDK model could not follow at its node (Important 1)', () => {
    const unresolvedModel = withMethods((method) => ({
      ...method,
      unmodelledShapes:
        method.name === 'create'
          ? [
              {
                kind: UnmodelledShapeKind.unresolvedReference,
                specPointer: '/paths/~1accounts/post/requestBody',
              },
            ]
          : [],
    }));

    expect(findShapes(unresolvedModel)).toEqual([
      expect.objectContaining({
        kind: UnwritableShapeKind.unresolvedReference,
        specPointer: '/paths/~1accounts/post/requestBody',
      }),
    ]);
  });

  it('locates a client with no environment at the config key environments (m2)', () => {
    const noEnvironmentModel: ISdkModel = {
      ...model,
      client: { ...model.client, environments: [] },
    };

    expect(findShapes(noEnvironmentModel)).toEqual([
      expect.objectContaining({
        kind: UnwritableShapeKind.noEnvironment,
        specPointer: null,
        configKeyPath: 'environments',
      }),
    ]);
  });

  it('lists a missing package name, which the tests import', () => {
    expect(findShapes({ ...model, targetPackages: [] })).toEqual([
      expect.objectContaining({ kind: UnwritableShapeKind.noPackageName, specPointer: null }),
    ]);
  });
});
