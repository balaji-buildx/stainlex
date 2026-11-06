import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { createConfigModule } from '@stainlex/config';
import { DiagnosticCollector, diagnosticCatalogue } from '@stainlex/diagnostics';
import { createOpenapiModule, NodeRemoteDocumentFetcher } from '@stainlex/openapi';
import { createSdkModelModule, type ISdkModel } from '@stainlex/sdk-model';
import { createSourcePositionsModule } from '@stainlex/source-positions';
import { type IOutputFile, UnwritableShapeKind } from '@stainlex/writer-kit';
import { afterAll, afterEach, describe, expect, it, vi } from 'vitest';

import { createTypescriptModule } from '../typescript.module.js';
import { importGeneratedClient } from './stub-server.spec-support.js';
import { compileStrictly } from './typescript-compile.spec-support.js';
import { requireShape } from './unwritable-shape.spec-support.js';

const context = { generatorVersion: '0.0.0-test' };
const { yamlSourceService } = createSourcePositionsModule();
const configModule = createConfigModule(yamlSourceService);
const openapiModule = createOpenapiModule(yamlSourceService, new NodeRemoteDocumentFetcher(null));
const { sdkModelBuilderService, modelNamingService } = createSdkModelModule(
  openapiModule,
  configModule,
);
const { typeScriptWriter } = createTypescriptModule(modelNamingService);
const temporaryDirectory = mkdtempSync(join(tmpdir(), 'stainlex-client-options-'));

afterEach(() => {
  vi.unstubAllEnvs();
});

afterAll(() => {
  rmSync(temporaryDirectory, { recursive: true, force: true });
});

/** One build of a config: its SDK model and what the writer wrote. */
interface IBuiltSdk {
  model: ISdkModel;
  files: readonly IOutputFile[];
}

/** A generated client, read through the option fields these tests check. */
interface IGeneratedClient {
  /** The resolved base URL. */
  baseURL: string;
  /** The resolved `api_version` option, when the config has one. */
  apiVersion?: string | null;
}

/** A generated client class, built from string options. */
type GeneratedClientClass = new (options: Record<string, string | null>) => IGeneratedClient;

/** The part of a generated `src/client.ts` these tests import: its classes, by name. */
type GeneratedClientModule = Record<string, GeneratedClientClass | undefined>;

/**
 * Builds the SDK model of a one-method API through the real pipeline, with the `client_settings`
 * lines given.
 *
 * @param clientSettings - the `client_settings` entries, each indented two spaces.
 * @returns the SDK model.
 */
async function buildModel(clientSettings: readonly string[]): Promise<ISdkModel> {
  const directory = mkdtempSync(join(temporaryDirectory, 'build-'));
  const specPath = join(directory, 'openapi.yml');
  const configPath = join(directory, 'stainless.yml');
  writeFileSync(
    specPath,
    [
      'openapi: 3.0.3',
      'info: { title: Pings, version: 1.0.0 }',
      'paths:',
      '  /pings:',
      '    get:',
      '      responses: { "204": { description: Pong. } }',
      '',
    ].join('\n'),
  );
  writeFileSync(
    configPath,
    [
      'organization: { name: acme }',
      'environments: { production: https://api.acme.example }',
      'client_settings:',
      ...clientSettings,
      'targets:',
      '  typescript: { package_name: acme }',
      'resources:',
      '  pings:',
      '    methods:',
      '      list: get /pings',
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
    throw new Error('the client options fixture did not load');
  }
  return sdkModelBuilderService.build(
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
}

/**
 * Builds a one-method SDK's model and writes it with the TypeScript writer.
 *
 * @param clientSettings - the `client_settings` entries, each indented two spaces.
 * @returns the SDK model and the files the writer wrote.
 */
async function buildSdk(clientSettings: readonly string[]): Promise<IBuiltSdk> {
  const model = await buildModel(clientSettings);
  return { model, files: await typeScriptWriter.write(model, context) };
}

/**
 * Reads the written client file.
 *
 * @param files - the writer's output.
 * @returns the content of `src/client.ts`.
 */
function readClientFile(files: readonly IOutputFile[]): string {
  const file = files.find(({ path }) => path === 'src/client.ts');
  if (file === undefined) {
    throw new Error('src/client.ts was not written');
  }
  return file.content;
}

/**
 * Imports a written SDK's client class by name.
 *
 * @param files - the writer's output.
 * @param className - the client class to import.
 * @returns the class.
 */
async function importClientClass(
  files: readonly IOutputFile[],
  className: string,
): Promise<GeneratedClientClass> {
  const generated = await importGeneratedClient<GeneratedClientModule>(files, temporaryDirectory);
  const clientClass = generated[className];
  if (clientClass === undefined) {
    throw new Error(`src/client.ts exports no ${className}`);
  }
  return clientClass;
}

/**
 * Asserts that a written SDK compiles as both kinds of consumer (R35).
 *
 * @param files - the writer's output.
 */
function expectCompiles(files: readonly IOutputFile[]): void {
  const outcome = compileStrictly(files, temporaryDirectory);

  expect(outcome.output).toBe('');
  expect(outcome.status).toBe(0);
}

const versionOption = [
  '  opts:',
  '    api_version:',
  '      type: string',
  '      read_env: ACME_VERSION',
  '      default: v3',
];

describe('client keys and option values in TypeScript (F10 contracts 1 and 2)', () => {
  it('default_client_name acme_cloud names the class AcmeCloud', async () => {
    const { files } = await buildSdk(['  default_client_name: acme_cloud']);

    const client = readClientFile(files);
    expect(client).toContain('export class AcmeCloud extends BaseAcmeCloud {');
    expect(client).toContain('static AcmeCloud = this;');
    expect(client).toContain('throw new Errors.AcmeCloudError(');
    expectCompiles(files);
  });

  it('default_env_prefix acme_cloud reads ACME_CLOUD_BASE_URL, and read_env stays as written', async () => {
    const { files } = await buildSdk([
      '  default_env_prefix: acme_cloud',
      '  opts:',
      '    token: { type: string, read_env: ACME_TOKEN }',
    ]);

    const client = readClientFile(files);
    expect(client).toContain("baseURL = readEnv('ACME_CLOUD_BASE_URL'),");
    expect(client).toContain("token = readEnv('ACME_TOKEN'),");
    vi.stubEnv('ACME_CLOUD_BASE_URL', 'https://env.acme.example');
    const Acme = await importClientClass(files, 'Acme');
    expect(new Acme({ token: 't' }).baseURL).toBe('https://env.acme.example');
    expectCompiles(files);
  });

  it('default v3 resolves argument, then env, then v3', async () => {
    const { files } = await buildSdk(versionOption);

    expect(readClientFile(files)).toContain("apiVersion = readEnv('ACME_VERSION') ?? 'v3',");
    const Acme = await importClientClass(files, 'Acme');
    expect(new Acme({}).apiVersion).toBe('v3');
    vi.stubEnv('ACME_VERSION', 'v5');
    expect(new Acme({}).apiVersion).toBe('v5');
    expect(new Acme({ apiVersion: 'v9' }).apiVersion).toBe('v9');
    expectCompiles(files);
  });

  it('a description becomes the doc comment', async () => {
    const { files } = await buildSdk([
      ...versionOption,
      '      description: The API version every request is sent with; see @stainlex-slot docs.',
    ]);

    expect(readClientFile(files)).toContain(
      [
        '  /**',
        '   * The API version every request is sent with; see @stainlex-slot docs.',
        '   *',
        "   * Defaults to process.env['ACME_VERSION'].",
        '   */',
        '  apiVersion?: string | undefined;',
      ].join('\n'),
    );
    expectCompiles(files);
  });

  it('an option with a default never throws at construction, and a nullable one keeps an explicit null', async () => {
    const { files } = await buildSdk([
      '  opts:',
      '    api_version: { type: string, read_env: ACME_VERSION, default: v3, nullable: true }',
      '    region: { type: string, default: eu }',
    ]);

    const client = readClientFile(files);
    expect(client).toContain("apiVersion = readEnv('ACME_VERSION') ?? 'v3',");
    expect(client).toContain('apiVersion: string | null;');
    expect(client).toContain(
      "@param {string | null | undefined} [opts.apiVersion=process.env['ACME_VERSION'] ?? v3]",
    );
    expect(client).toContain('region: string;');
    expect(client).not.toContain('is missing');
    const Acme = await importClientClass(files, 'Acme');
    expect(new Acme({}).apiVersion).toBe('v3');
    expect(new Acme({ apiVersion: null }).apiVersion).toBeNull();
    expectCompiles(files);
  });

  it('a nullable option documents the null it falls back to, as its binding does', async () => {
    const { files } = await buildSdk([
      '  opts:',
      '    token: { type: string, read_env: ACME_TOKEN, nullable: true }',
    ]);

    const client = readClientFile(files);
    expect(client).toContain("token = readEnv('ACME_TOKEN') ?? null,");
    expect(client).toContain(
      "@param {string | null | undefined} [opts.token=process.env['ACME_TOKEN'] ?? null]",
    );
  });

  it('non-string defaults without read_env are written as literals and compile: integer 3, boolean false', async () => {
    const { files } = await buildSdk([
      '  opts:',
      '    retries: { type: integer, default: 3 }',
      '    verbose: { type: boolean, default: false }',
    ]);

    const client = readClientFile(files);
    expect(client).toContain('retries = 3,');
    expect(client).toContain('verbose = false,');
    expect(client).toContain('retries: number;');
    expectCompiles(files);
  });

  it.each(['number', 'integer', 'boolean'])(
    'lists a %s option that reads an environment variable for F10 (M2) rather than writing a client that does not compile (OD-14)',
    async (type) => {
      const model = await buildModel([
        '  opts:',
        `    level: { type: ${type}, read_env: ACME_LEVEL }`,
      ]);

      const shape = requireShape(
        typeScriptWriter.findUnwritableShapes(model),
        UnwritableShapeKind.nonStringEnvironmentOption,
      );
      expect(shape.owner).toBe('F10 (M2)');
      expect(shape.description).toBe(
        `option level: a ${type} option cannot read ACME_LEVEL, because converting an environment string is not sourced (UNCONFIRMED)`,
      );
    },
  );

  it('a required option still throws at construction, naming its variable', async () => {
    const { files } = await buildSdk([
      '  opts:',
      '    token: { type: string, read_env: ACME_TOKEN, description: The token. }',
    ]);

    const Acme = await importClientClass(files, 'Acme');
    expect(() => new Acme({})).toThrow(/The ACME_TOKEN environment variable is missing or empty/);
    expect(new Acme({ token: 't' }).baseURL).toBe('https://api.acme.example');
  });

  it.each([
    ['environment', /option environment: environment is already taken by the client constructor/],
    ['opts', /option opts: opts is already taken by the client constructor/],
  ])(
    'lists an option named %s as clientMemberCollision rather than writing a client that does not compile',
    async (optionName, description) => {
      const model = await buildModel([
        '  opts:',
        `    ${optionName}: { type: string, nullable: true }`,
      ]);

      const shape = requireShape(
        typeScriptWriter.findUnwritableShapes(model),
        UnwritableShapeKind.clientMemberCollision,
      );
      expect(shape.owner).toBe('F21 (M2)');
      expect(shape.description).toMatch(description);
    },
  );
});
