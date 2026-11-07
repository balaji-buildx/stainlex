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

/** A scratch directory outside the repository, so nothing resolves from the workspace's packages. */
const temporaryDirectory = mkdtempSync(join(tmpdir(), 'stainlex-web-socket-check-'));

/** An unauthenticated realtime API: one HTTP route, and a websocket method with both classes. */
const specYaml = [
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

const configYaml = [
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

/**
 * Builds the realtime SDK model through the real pipeline.
 *
 * @returns the SDK model.
 */
async function buildRealtimeModel(): Promise<ISdkModel> {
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
    throw new Error('the realtime spec did not load');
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

describe("a websocket SDK and stainlex build's check step (OD-28)", () => {
  it('a websocket SDK passes the build check: its lint step type-checks with the toolchain', async () => {
    const model = await buildRealtimeModel();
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

    expect(`${lint.stdout}${lint.stderr}`).toBe('');
    expect(lint.status).toBe(0);
  });
});
