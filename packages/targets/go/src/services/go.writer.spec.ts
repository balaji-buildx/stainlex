import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { createConfigModule } from '@stainlex/config';
import { DiagnosticCollector, diagnosticCatalogue } from '@stainlex/diagnostics';
import { createOpenapiModule, NodeRemoteDocumentFetcher } from '@stainlex/openapi';
import { createSdkModelModule, type ISdkModel } from '@stainlex/sdk-model';
import { createSourcePositionsModule } from '@stainlex/source-positions';
import {
  GoModulePathConflictException,
  type IOutputFile,
  ToolchainKind,
  UnwritableShapeKind,
} from '@stainlex/writer-kit';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { EnvService, ToolchainService } from '../../../../core/src/index.js';
import { listUnformattedGoFiles } from '../../../../../test/support/gofmt-check.mjs';
import { planGoSeed, requireGoModuleCache } from '../../../../../tools/seed-go-modules.mjs';
import { createGoModule } from '../go.module.js';
import { goColdBuildTimeoutMs } from '../../../../../test/support/go-build-limit.mjs';

const repositoryRoot = fileURLToPath(new URL('../../../../../', import.meta.url));
const clientCoreDirectory = join(repositoryRoot, 'packages/conformance/fixtures/client-core');
const context = { generatorVersion: '0.0.0-test' };
const toolchain = new ToolchainService(new EnvService());

/** A spec with fields, options and descriptions of very different lengths, to test alignment. */
const alignmentSpec = `openapi: 3.0.3
info: { title: Alignment API, version: 1.0.0 }
paths:
  /widgets/{widget_identifier}:
    post:
      operationId: updateWidget
      parameters:
        - { name: widget_identifier, in: path, required: true, schema: { type: string } }
      requestBody:
        required: true
        content:
          application/json:
            schema:
              type: object
              required: [n]
              properties:
                n: { type: integer }
                a_much_longer_optional_field_name: { type: string, description: Optional and long. }
                flag: { type: boolean }
      responses:
        '200':
          description: The widget.
          content:
            application/json:
              schema: { $ref: '#/components/schemas/Widget' }
    delete:
      operationId: deleteWidget
      parameters:
        - { name: widget_identifier, in: path, required: true, schema: { type: string } }
      responses:
        '204': { description: Deleted. }
components:
  schemas:
    Widget:
      type: object
      required: [id, size_in_bytes]
      properties:
        id: { type: string }
        size_in_bytes: { type: integer, description: The size, a field whose description is long enough to wrap past eighty characters of text. }
        ratio: { type: number, nullable: true }
        tags: { type: array, items: { type: string } }
  securitySchemes:
    BearerAuth: { type: http, scheme: bearer }
security:
  - BearerAuth: []
`;

/** The alignment spec's config: two options of very different name lengths. */
const alignmentConfig = `organization: { name: widgetco }
environments:
  production: https://api.widgets.invalid
client_settings:
  opts:
    a: { type: string, read_env: WIDGETCO_A, auth: { security_scheme: BearerAuth } }
    an_option_with_a_rather_long_name: { type: string }
resources:
  widgets:
    models: { widget: Widget }
    methods:
      update: post /widgets/{widget_identifier}
      delete: delete /widgets/{widget_identifier}
targets:
  go: { package_name: widgetco, options: { go_module_path_override: example.invalid/widgetco-go } }
`;

/**
 * Builds the SDK model of a fixture directory through the real pipeline.
 *
 * @param directory - holds `openapi.yml` and `stainless.yml`.
 * @returns the model.
 */
async function buildFixtureModel(directory: string): Promise<ISdkModel> {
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
    throw new Error(`the fixture at ${directory} did not load`);
  }
  return sdkModelBuilderService.build(
    {
      spec,
      configDocument,
      config,
      editions: configModule.editionService.resolve(config, collector, configDocument.positions),
      extensionScanTargets: { enabledTargets: ['go'], generatedTargets: ['go'] },
      reservedTypeNames: [],
    },
    collector,
  );
}

/**
 * Builds the model of an inline spec and config.
 *
 * @param root - a scratch directory.
 * @param specYaml - the spec.
 * @param configYaml - the config.
 * @returns the model.
 */
async function buildInlineModel(
  root: string,
  specYaml: string,
  configYaml: string,
): Promise<ISdkModel> {
  const directory = mkdtempSync(join(root, 'fixture-'));
  writeFileSync(join(directory, 'openapi.yml'), specYaml);
  writeFileSync(join(directory, 'stainless.yml'), configYaml);
  return buildFixtureModel(directory);
}

/**
 * Writes files under a directory.
 *
 * @param directory - the SDK's root.
 * @param files - the files.
 */
function writeTree(directory: string, files: readonly IOutputFile[]): void {
  for (const file of files) {
    mkdirSync(dirname(join(directory, file.path)), { recursive: true });
    writeFileSync(join(directory, file.path), file.content);
  }
}

/**
 * Runs a Go command in a directory against the seeded module cache, offline.
 *
 * @param directory - the module's root.
 * @param args - the `go` arguments.
 */
function runGoOffline(directory: string, args: readonly string[]): void {
  execFileSync(toolchain.resolve(ToolchainKind.go), args, {
    cwd: directory,
    env: new EnvService().resolveChildEnvironment(planGoSeed(repositoryRoot).offlineEnv),
    stdio: 'pipe',
  });
}

describe('GoWriter on client-core (M4 task 326)', () => {
  const { yamlSourceService } = createSourcePositionsModule();
  const { modelNamingService } = createSdkModelModule(
    createOpenapiModule(yamlSourceService, new NodeRemoteDocumentFetcher(null)),
    createConfigModule(yamlSourceService),
  );
  const { goWriter } = createGoModule(modelNamingService);
  let root: string;
  let model: ISdkModel;
  let files: readonly IOutputFile[];

  beforeAll(async () => {
    root = mkdtempSync(join(tmpdir(), 'stainlex-go-writer-'));
    model = await buildFixtureModel(clientCoreDirectory);
    files = await goWriter.write(model, context);
  });

  afterAll(() => {
    rmSync(root, { recursive: true, force: true });
  });

  it('finds no unwritable shape, and warns of each client behaviour it leaves out', () => {
    const { shapes, warnings } = goWriter.inspect(model);

    expect(shapes).toEqual([]);
    expect(warnings.map(({ code, description }) => ({ code, description }))).toEqual(
      [
        'client: option acme_version sent in the header',
        'client: option acme_version default',
        'client: option region default',
        'client: option region server variable',
        'client: environment sandbox',
        'client: environment regional',
        'client: the idempotency header',
        'resource cards: default header X-Cards',
        'method cards.export: request defaults',
      ].map((behaviour) => ({
        code: 'Unsupported/BehaviourNotWritten',
        description: `${behaviour} is not written yet (F23 (M5))`,
      })),
    );
  });

  it('writes the same bytes twice (P3)', async () => {
    expect(await goWriter.write(model, context)).toEqual(files);
  });

  it('writes the generated files it owns as snapshotted', () => {
    const generated = files.filter(({ path }) =>
      ['go.mod', 'aliases.go', 'card.go', 'client.go', 'internal/version.go'].includes(path),
    );
    for (const file of generated) {
      expect(file.content).toMatchSnapshot(file.path);
    }
  });

  it('ships the encoding/json fork with its Go Authors headers and Go licence beside it', () => {
    const fork = files.filter(({ path }) => path.startsWith('internal/encoding/json/'));
    const licence = fork.find(({ path }) => path === 'internal/encoding/json/LICENSE');

    expect(licence?.content).toMatch(/^Copyright 2009 The Go Authors\./);
    // `opt.go` and `time.go` are the reference SDK's own additions to the fork, fenced `EDIT(begin)`,
    // with no Go Authors header (H:internal/encoding/json/opt.go@8dd4897, time.go@8dd4897).
    const goAuthorsFiles = fork.filter(
      ({ path }) => /json\/[a-z]+\.go$/.test(path) && !/\/(opt|time)\.go$/.test(path),
    );

    expect(goAuthorsFiles.length).toBe(8);
    expect(
      goAuthorsFiles.every(({ content }) =>
        content.includes('The Go Authors. All rights reserved.'),
      ),
    ).toBe(true);
  });

  it(
    'writes gofmt-canonical source that builds and vets offline',
    { timeout: goColdBuildTimeoutMs },
    () => {
      requireGoModuleCache(repositoryRoot);
      const directory = join(root, 'client-core');
      writeTree(directory, files);

      expect(listUnformattedGoFiles(toolchain, directory)).toEqual([]);
      expect(() => runGoOffline(directory, ['vet', './...'])).not.toThrow();
    },
  );

  it(
    'aligns fields and options of very different name lengths as gofmt does',
    { timeout: goColdBuildTimeoutMs },
    async () => {
      requireGoModuleCache(repositoryRoot);
      const alignmentModel = await buildInlineModel(root, alignmentSpec, alignmentConfig);
      const alignmentFiles = await goWriter.write(alignmentModel, context);
      const directory = join(root, 'alignment');
      writeTree(directory, alignmentFiles);

      expect(goWriter.inspect(alignmentModel).shapes).toEqual([]);
      expect(listUnformattedGoFiles(toolchain, directory)).toEqual([]);
      expect(() => runGoOffline(directory, ['vet', './...'])).not.toThrow();
    },
  );

  it('refuses what the skeleton does not write, naming each shape', async () => {
    const refusedConfig = alignmentConfig
      .replace(
        'go: { package_name: widgetco, options: { go_module_path_override: example.invalid/widgetco-go } }',
        'go: { package_name: widgetco }',
      )
      .replace(
        '      delete: delete /widgets/{widget_identifier}\n',
        '      delete: delete /widgets/{widget_identifier}\n    subresources:\n      parts:\n        methods:\n          remove: delete /widgets/{widget_identifier}\n',
      );
    const refusedModel = await buildInlineModel(root, alignmentSpec, refusedConfig);
    const { shapes } = goWriter.inspect(refusedModel);

    expect(shapes.map(({ kind, description }) => ({ kind, description }))).toEqual(
      [
        'a module path: set module_path, go_module_path_override or production_repo',
        'resource widgets: sub-resources',
      ].map((description) => ({ kind: UnwritableShapeKind.outsideSkeleton, description })),
    );
  });

  it('f23-acceptance-5: inspect raises Go/ModulePathConflict when module_path and the override differ', async () => {
    const conflictingConfig = alignmentConfig.replace(
      'go: { package_name: widgetco, options:',
      'go: { package_name: widgetco, module_path: example.invalid/other, options:',
    );
    const conflictingModel = await buildInlineModel(root, alignmentSpec, conflictingConfig);

    expect(() => goWriter.inspect(conflictingModel)).toThrow(GoModulePathConflictException);
  });

  it('derives the module path from the production repository and writes go 1.22 by default', async () => {
    const derivedConfig = alignmentConfig.replace(
      'go: { package_name: widgetco, options: { go_module_path_override: example.invalid/widgetco-go } }',
      'go: { package_name: widgetco, production_repo: acme/widgetco-go }',
    );
    const derivedModel = await buildInlineModel(root, alignmentSpec, derivedConfig);
    const goMod = (await goWriter.write(derivedModel, context)).find(
      ({ path }) => path === 'go.mod',
    );

    expect(goWriter.inspect(derivedModel).shapes).toEqual([]);
    expect(goMod?.content.startsWith('module github.com/acme/widgetco-go\n\ngo 1.22\n')).toBe(true);
  });

  it('refuses a package name that is no Go identifier, and an option whose name the runtime takes', async () => {
    const refusedConfig = alignmentConfig
      .replace('go: { package_name: widgetco,', 'go: { package_name: widget-co,')
      .replace(
        '    an_option_with_a_rather_long_name: { type: string }',
        '    execute: { type: string }',
      );
    const refusedModel = await buildInlineModel(root, alignmentSpec, refusedConfig);

    expect(goWriter.inspect(refusedModel).shapes.map(({ configKeyPath }) => configKeyPath)).toEqual(
      ['targets.go.package_name', 'client_settings.opts.execute'],
    );
  });
});
