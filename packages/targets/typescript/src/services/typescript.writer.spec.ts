import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { createConfigModule } from '@stainlex/config';
import { DiagnosticCollector, diagnosticCatalogue } from '@stainlex/diagnostics';
import { createOpenapiModule, NodeRemoteDocumentFetcher } from '@stainlex/openapi';
import {
  createSdkModelModule,
  type ISdkModel,
  ParameterLocation,
  SecuritySchemeKind,
  UnmodelledShapeKind,
} from '@stainlex/sdk-model';
import { createSourcePositionsModule } from '@stainlex/source-positions';
import {
  TargetCheckStep,
  type IOutputFile,
  UnwritableSdkModelException,
} from '@stainlex/writer-kit';
import { beforeAll, describe, expect, it } from 'vitest';

import { createTypescriptModule } from '../typescript.module.js';

const fixtureDirectory = fileURLToPath(
  new URL('../../../../../test/fixtures/acme/m0/', import.meta.url),
);
const context = { generatorVersion: '0.0.0-test' };

/**
 * Builds the SDK model of the acme M0 fixture through the real pipeline, so the writer is tested
 * against the wire names, positional flags and params type names the SDK model really produces.
 *
 * @returns the fixture's SDK model.
 */
async function buildFixtureModel(): Promise<ISdkModel> {
  const { yamlSourceService } = createSourcePositionsModule();
  const configModule = createConfigModule(yamlSourceService);
  const openapiModule = createOpenapiModule(yamlSourceService, new NodeRemoteDocumentFetcher(null));
  const { sdkModelBuilderService } = createSdkModelModule(openapiModule, configModule);
  const collector = new DiagnosticCollector(diagnosticCatalogue);
  const configDocument = configModule.configLoaderService.load(
    join(fixtureDirectory, 'stainless.yml'),
    collector,
  );
  const config = configModule.configValidationService.validate(configDocument, collector);
  const spec = await openapiModule.specLoaderService.load(
    {
      specPaths: [join(fixtureDirectory, 'openapi.yml')],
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
    },
    collector,
  );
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

  it('writes exactly: src/client.ts, src/core/api-promise.ts, src/core/error.ts, src/core/resource.ts, src/index.ts, src/internal/env.ts, src/internal/headers.ts, src/internal/request-options.ts, src/internal/retry.ts, src/resources/accounts.ts, src/resources/index.ts, tests/api-resources/accounts.test.ts', () => {
    expect(files.map((file) => file.path).sort()).toEqual([
      'src/client.ts',
      'src/core/api-promise.ts',
      'src/core/error.ts',
      'src/core/resource.ts',
      'src/index.ts',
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

  it('refuses a security scheme it cannot write rather than dropping the credential', async () => {
    const basicModel: ISdkModel = {
      ...model,
      client: {
        ...model.client,
        securitySchemes: model.client.securitySchemes.map((scheme) => ({
          ...scheme,
          kind: SecuritySchemeKind.basic,
        })),
      },
    };

    await expect(typeScriptWriter.write(basicModel, context)).rejects.toThrow(
      new UnwritableSdkModelException(
        'typescript',
        'security scheme BearerAuth',
        'basic credentials; M0 writes bearer tokens only',
      ),
    );
  });

  it('refuses a header parameter rather than dropping it', async () => {
    const headerModel: ISdkModel = {
      ...model,
      resources: model.resources.map((resource) => ({
        ...resource,
        methods: resource.methods.map((method) => ({
          ...method,
          parameters: method.parameters.map((parameter) => ({
            ...parameter,
            location: parameter.isPositional ? parameter.location : ParameterLocation.header,
          })),
        })),
      })),
    };

    await expect(typeScriptWriter.write(headerModel, context)).rejects.toThrow(
      'cannot write method accounts.create yet: params sent in header',
    );
  });

  it('refuses a request body that is not JSON rather than writing the method without it', async () => {
    const multipartModel: ISdkModel = {
      ...model,
      resources: model.resources.map((resource) => ({
        ...resource,
        methods: resource.methods.map((method) => ({
          ...method,
          requestMediaType: method.name === 'create' ? 'multipart/form-data' : null,
        })),
      })),
    };

    await expect(typeScriptWriter.write(multipartModel, context)).rejects.toThrow(
      new UnwritableSdkModelException(
        'typescript',
        'method accounts.create',
        'request body sent as multipart/form-data; M0 writes application/json bodies only',
      ),
    );
  });

  it('refuses a success response that is not JSON rather than typing it void', async () => {
    const binaryModel: ISdkModel = {
      ...model,
      resources: model.resources.map((resource) => ({
        ...resource,
        methods: resource.methods.map((method) => ({
          ...method,
          responseType: method.name === 'retrieve' ? null : method.responseType,
          responseMediaType:
            method.name === 'retrieve' ? 'application/octet-stream' : method.responseMediaType,
        })),
      })),
    };

    await expect(typeScriptWriter.write(binaryModel, context)).rejects.toThrow(
      new UnwritableSdkModelException(
        'typescript',
        'method accounts.retrieve',
        'success response sent as application/octet-stream; M0 reads application/json responses only',
      ),
    );
  });

  it('refuses a non-JSON body before a header parameter, so the reason names the body', async () => {
    const headerAndMultipartModel: ISdkModel = {
      ...model,
      resources: model.resources.map((resource) => ({
        ...resource,
        methods: resource.methods.map((method) => ({
          ...method,
          requestMediaType: method.name === 'create' ? 'multipart/form-data' : null,
          parameters: method.parameters.map((parameter) => ({
            ...parameter,
            location: parameter.isPositional ? parameter.location : ParameterLocation.header,
          })),
        })),
      })),
    };

    await expect(typeScriptWriter.write(headerAndMultipartModel, context)).rejects.toThrow(
      'cannot write method accounts.create yet: request body sent as multipart/form-data',
    );
  });

  it.each([
    [
      UnmodelledShapeKind.requestBodyReference,
      '#/components/requestBodies/Upload',
      "request body written as a $ref to '#/components/requestBodies/Upload'; M0 reads inline request bodies only",
    ],
    [
      UnmodelledShapeKind.responseReference,
      '#/components/responses/Stored',
      "success response written as a $ref to '#/components/responses/Stored'; M0 reads inline responses only",
    ],
    [
      UnmodelledShapeKind.parameterReference,
      '#/components/parameters/Limit',
      "parameter written as a $ref to '#/components/parameters/Limit'; M0 reads inline parameters only",
    ],
    [
      UnmodelledShapeKind.jsonBodyWithoutFields,
      null,
      'JSON request body with no named fields (a free-form object, or one composing a model or a union); M0 sends a body as named fields only',
    ],
  ])('refuses a %s rather than writing the method without it', async (kind, reference, reason) => {
    const unmodelledModel: ISdkModel = {
      ...model,
      resources: model.resources.map((resource) => ({
        ...resource,
        methods: resource.methods.map((method) => ({
          ...method,
          unmodelledShapes: method.name === 'create' ? [{ kind, reference }] : [],
        })),
      })),
    };

    await expect(typeScriptWriter.write(unmodelledModel, context)).rejects.toThrow(
      new UnwritableSdkModelException('typescript', 'method accounts.create', reason),
    );
  });

  it('raises the refusal as a domain failure that exits 1', async () => {
    const basicModel: ISdkModel = {
      ...model,
      client: {
        ...model.client,
        securitySchemes: model.client.securitySchemes.map((scheme) => ({
          ...scheme,
          kind: SecuritySchemeKind.basic,
        })),
      },
    };

    await expect(typeScriptWriter.write(basicModel, context)).rejects.toMatchObject({
      code: 'unwritableSdkModel',
      exitCode: 1,
      target: 'typescript',
    });
  });

  it('refuses two security schemes rather than letting one Authorization header replace the other', async () => {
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
        securitySchemes: [scheme, { ...scheme, name: 'AdminAuth' }],
      },
    };

    await expect(typeScriptWriter.write(twoSchemeModel, context)).rejects.toThrow(
      'cannot write client Acme yet: 2 security schemes would each set the Authorization header',
    );
  });

  it('refuses params that have no params type name rather than typing them never', async () => {
    const unnamedParamsModel: ISdkModel = {
      ...model,
      resources: model.resources.map((resource) => ({
        ...resource,
        methods: resource.methods.map((method) => ({ ...method, paramsTypeName: null })),
      })),
    };

    await expect(typeScriptWriter.write(unnamedParamsModel, context)).rejects.toThrow(
      'cannot write method accounts.create yet: non-positional parameters without a params type name',
    );
  });
});
