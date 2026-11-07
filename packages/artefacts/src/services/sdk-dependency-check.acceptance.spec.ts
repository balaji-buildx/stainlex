import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { createConfigModule } from '@stainlex/config';
import { DiagnosticCollector, diagnosticCatalogue } from '@stainlex/diagnostics';
import { createOpenapiModule, NodeRemoteDocumentFetcher } from '@stainlex/openapi';
import { createSdkModelModule, type ISdkModel } from '@stainlex/sdk-model';
import { createSourcePositionsModule } from '@stainlex/source-positions';
import { createTypescriptModule } from '@stainlex/target-typescript';
import type { IOutputFile } from '@stainlex/writer-kit';
import { afterAll, describe, expect, it } from 'vitest';

import { TypeScriptPackageFilesService } from './typescript-package-files.service.js';

/** The repository root, whose installation is the check toolchain (ruling G42, OD-28). */
const repositoryRoot = fileURLToPath(new URL('../../../../', import.meta.url));

/**
 * Finds a package in the check toolchain the way core's `CheckCommandRunnerService` does: in the
 * `node_modules` directories above the repository root's `package.json`.
 */
const toolchainRequire = createRequire(join(repositoryRoot, 'package.json'));

const { yamlSourceService } = createSourcePositionsModule();
const configModule = createConfigModule(yamlSourceService);
const openapiModule = createOpenapiModule(yamlSourceService, new NodeRemoteDocumentFetcher(null));
const { sdkModelBuilderService, modelNamingService } = createSdkModelModule(
  openapiModule,
  configModule,
);
const { typeScriptWriter } = createTypescriptModule(modelNamingService);

/** What the check's lint step printed, and how it exited. */
interface ILintOutcome {
  /** tsc's output, empty on success. */
  output: string;
  /** tsc's exit status. */
  status: number | null;
}

/** A scratch directory outside the repository, so nothing resolves from the workspace's packages. */
const temporaryDirectory = mkdtempSync(join(tmpdir(), 'stainlex-dependency-check-'));

/** An unauthenticated realtime API: one HTTP route, and a websocket method with both classes. */
const realtimeSpecYaml = [
  'openapi: 3.1.0',
  'info: { title: Realtime API, version: 1.0.0 }',
  'paths:',
  '  /health:',
  '    get:',
  "      responses: { '200': { description: OK } }",
  'components:',
  '  schemas:',
  '    ClientEvent:',
  '      oneOf: [{ $ref: "#/components/schemas/Ping" }]',
  '      discriminator: { propertyName: type }',
  '    ServerEvent:',
  '      oneOf: [{ $ref: "#/components/schemas/Pong" }]',
  '      discriminator: { propertyName: type }',
  '    Ping: { type: object, required: [type], properties: { type: { const: ping } } }',
  '    Pong: { type: object, required: [type], properties: { type: { const: pong } } }',
  '',
].join('\n');

const realtimeConfigYaml = [
  'organization: { name: acme }',
  'environments: { production: https://api.acme.example }',
  'targets:',
  '  typescript: { package_name: acme }',
  'resources:',
  '  $client:',
  '    methods:',
  '      health: get /health',
  '  realtime:',
  '    methods:',
  '      connect: { type: websocket, path: /realtime, client_event_schema_uri: ClientEvent, server_event_schema_uri: ServerEvent }',
  '',
].join('\n');

/** A 3.1 API with one HTTP route and one webhook, `card.created`. */
const webhooksSpecYaml = [
  'openapi: 3.1.0',
  'info: { title: Acme API, version: 1.0.0 }',
  'paths:',
  '  /health:',
  '    get:',
  "      responses: { '200': { description: OK } }",
  'webhooks:',
  '  cardCreated:',
  '    post:',
  "      requestBody: { content: { application/json: { schema: { $ref: '#/components/schemas/CardCreatedEvent' } } } }",
  "      responses: { '200': { description: OK } }",
  'components:',
  '  schemas:',
  '    CardCreatedEvent: { type: object, required: [type], properties: { type: { const: card.created } } }',
  '',
].join('\n');

/** A config whose `webhooks` resource has a verified and an unverified webhook-unwrap method. */
const webhooksConfigYaml = [
  'organization: { name: acme }',
  'environments: { production: https://api.acme.example }',
  'client_settings:',
  '  opts:',
  '    webhook_secret: { type: string, nullable: true, read_env: ACME_WEBHOOK_SECRET }',
  'targets:',
  '  typescript: { package_name: acme }',
  'resources:',
  '  $client:',
  '    methods:',
  '      health: get /health',
  '  webhooks:',
  '    methods:',
  '      unwrap: { type: webhook_unwrap, discriminator: type, webhook_key_opt: webhook_secret }',
  '      unsafe_unwrap: { type: webhook_unwrap, discriminator: type, webhook_key_opt: null }',
  '',
].join('\n');

/**
 * Builds an SDK model through the real pipeline.
 *
 * @param specYaml - the spec.
 * @param configYaml - the config.
 * @returns the SDK model.
 */
async function buildModel(specYaml: string, configYaml: string): Promise<ISdkModel> {
  const directory = mkdtempSync(join(temporaryDirectory, 'input-'));
  writeFileSync(join(directory, 'openapi.yml'), specYaml);
  writeFileSync(join(directory, 'stainless.yml'), configYaml);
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
    throw new Error('the spec did not load');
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
 * Writes files below a directory.
 *
 * @param directory - the directory.
 * @param files - the files, at paths relative to it.
 */
function writeFiles(directory: string, files: readonly IOutputFile[]): void {
  for (const file of files) {
    const target = join(directory, file.path);
    mkdirSync(dirname(target), { recursive: true });
    writeFileSync(target, file.content);
  }
}

/**
 * Resolves a package in the check toolchain, as `CheckCommandRunnerService.resolveInstalledPath`
 * does.
 *
 * @param packageName - the package.
 * @returns its directory.
 */
function resolveToolchainPackage(packageName: string): string {
  const found = (toolchainRequire.resolve.paths(packageName) ?? [])
    .map((directory) => join(directory, packageName))
    .find((candidate) => existsSync(candidate));
  if (found === undefined) {
    throw new Error(`${packageName} is not installed with stainlex`);
  }
  return found;
}

afterAll(() => {
  rmSync(temporaryDirectory, { recursive: true, force: true });
});

/**
 * Writes an SDK and its check configs outside the repository, then runs the check's lint step,
 * `tsc --noEmit -p tsconfig.json`, from the config directory.
 *
 * @param model - the SDK model.
 * @returns tsc's output and exit status.
 */
async function runLintStep(model: ISdkModel): Promise<ILintOutcome> {
  const packageFilesService = new TypeScriptPackageFilesService();
  const sdkPath = mkdtempSync(join(temporaryDirectory, 'sdk-'));
  const configDirectory = mkdtempSync(join(temporaryDirectory, 'check-'));
  writeFiles(sdkPath, [
    ...(await typeScriptWriter.write(model, { generatorVersion: '0.0.0-test' })),
    ...packageFilesService.build(model),
  ]);
  writeFiles(
    configDirectory,
    packageFilesService.buildCheckConfigFiles(model, {
      sdkPath,
      configDirectory,
      resolvePackageDirectory: resolveToolchainPackage,
    }),
  );
  const lint = spawnSync(
    process.execPath,
    [join(resolveToolchainPackage('typescript'), 'bin/tsc'), '--noEmit', '-p', 'tsconfig.json'],
    { cwd: configDirectory, encoding: 'utf8' },
  );
  return { output: `${lint.stdout}${lint.stderr}`, status: lint.status };
}

describe("an SDK's third-party dependencies and stainlex build's check step (OD-28)", () => {
  it('a websocket SDK passes the build check: its lint step type-checks with the toolchain', async () => {
    const lint = await runLintStep(await buildModel(realtimeSpecYaml, realtimeConfigYaml));

    expect(lint.output).toBe('');
    expect(lint.status).toBe(0);
  });

  it('a webhook SDK passes the build check: standardwebhooks resolves from the toolchain (F17)', async () => {
    const lint = await runLintStep(await buildModel(webhooksSpecYaml, webhooksConfigYaml));

    expect(lint.output).toBe('');
    expect(lint.status).toBe(0);
  });
});
