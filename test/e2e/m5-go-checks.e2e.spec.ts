import { execFile } from 'node:child_process';
import {
  cpSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { promisify, stripVTControlCharacters } from 'node:util';

import { createConfigModule } from '@stainlex/config';
import { EnvService, ToolchainService } from '@stainlex/core';
import { createOpenapiModule, NodeRemoteDocumentFetcher } from '@stainlex/openapi';
import { createSdkModelModule, type ISdkModel, type ModelNamingService } from '@stainlex/sdk-model';
import { createSourcePositionsModule, YamlEditService } from '@stainlex/source-positions';
import { createGoModule, goTarget } from '../../packages/targets/go/src/index.js';
import { ToolchainKind } from '@stainlex/writer-kit';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { buildFixtureModel } from '../../packages/targets/go/test/fixture-model.js';
import { planGoSeed, requireGoModuleCache } from '../../tools/seed-go-modules.mjs';
import { listUnformattedGoFiles } from '../support/gofmt-check.mjs';
import { repositoryRoot, resolveSuiteScratchRoot, runTool } from './e2e-support.js';

/**
 * M5b gate 468, end to end: `go vet`, `go build` and `gofmt` over every conformance fixture SDK the
 * Go writer writes, on both surfaces (`f23-acceptance-4`), and the conformance run on the
 * `go.mod` floor's Go, 1.22.12 (`f23-acceptance-1 (matrix)`).
 *
 * @remarks
 * - **A fixture "builds for Go"** when `GoWriter.inspect` refuses none of its shapes: the build
 *   then writes an SDK, as `ConformanceFixtureService` does for a scenario that expects one. The
 *   staging is that service's overlay: `package_name: acme` and the driver's module path default
 *   when the fixture sets none, and `enable_v2: true` for v2. Which fixtures are written is pinned
 *   in `writtenFixtureNames`, so a change to what the writer refuses shows here.
 * - `go vet ./...` and `go build ./...` run offline from the seeded module proxy on the `go` on
 *   `PATH`, and must exit 0 with an empty stderr; `gofmt -s -l` must list no file.
 * - **The matrix** runs `m5-go-conformance.e2e.spec.ts` in its own Vitest process with
 *   `STAINLEX_MATRIX_GO=1.22.12`, which becomes `GOTOOLCHAIN=go1.22.12` read from the seeded
 *   toolchain module. That spec runs v2 and then v1 and carries the 0 `fail` and the exact
 *   `notWritten`, `divergence`, `notApplicable` and `exceptedRows` lists of 463 and 464, so exit 0
 *   means the same lists on 1.22.
 */

/** The Go version of the matrix's floor cell: the patch release of the default `go 1.22` directive. */
const floorGoVersion = '1.22.12';

/** How long the 1.22.12 conformance run may take: the 1.27.3 run's limit, on a cold toolchain. */
const matrixTimeoutMs = 3_600_000;

/** How long one fixture's `go vet` and `go build` may take on a cold Go build cache. */
const goCommandTimeoutMs = 600_000;

/** The conformance fixtures' directory. */
const fixturesDirectory = join(repositoryRoot, 'packages/conformance/fixtures');

/** The conformance spec the matrix cell runs. */
const conformanceSpecPath = 'test/e2e/m5-go-conformance.e2e.spec.ts';

/** The build variants, with the `enable_v2` option each sets. */
const buildVariants: ReadonlyArray<{ name: string; isV2: boolean }> = [
  { name: 'v1', isV2: false },
  { name: 'v2', isV2: true },
];

/** Every conformance fixture, by its directory name. */
const fixtureNames: readonly string[] = readdirSync(fixturesDirectory).sort();

/**
 * The fixtures the Go writer writes an SDK for on both surfaces, by `<fixture>@<variant>`.
 */
const writtenFixtureNames: readonly string[] = [
  'auth-legacy@v1',
  'auth-legacy@v2',
  'auth-oauth@v1',
  'auth-oauth@v2',
  'auth@v1',
  'auth@v2',
  'basic@v2',
  'browser-dangerous-allow@v1',
  'browser-dangerous-allow@v2',
  'browser@v1',
  'browser@v2',
  'client-core-static@v1',
  'client-core-static@v2',
  'pagination-single@v1',
  'streaming-default@v2',
  'streaming-handlers@v2',
  'streaming-jsonl@v2',
  'streaming@v2',
];

const scratchRoot = resolveSuiteScratchRoot('m5-go-checks');
const toolchain = new ToolchainService(new EnvService());
const yamlEditService = new YamlEditService();
const execFileText = promisify(execFile);

/**
 * Stages a fixture as the conformance overlay does and builds its SDK model.
 *
 * @param fixture - the fixture's directory name.
 * @param isV2 - whether the Go v2 surface is selected.
 * @param stagedDirectory - an empty scratch directory to stage the copy in.
 * @returns the fixture's SDK model.
 */
async function buildStagedModel(
  fixture: string,
  isV2: boolean,
  stagedDirectory: string,
): Promise<ISdkModel> {
  cpSync(join(fixturesDirectory, fixture), stagedDirectory, { recursive: true });
  const configPath = join(stagedDirectory, 'stainless.yml');
  let config = readFileSync(configPath, 'utf8');
  const targetSegments = ['targets', 'go'];
  if (!yamlEditService.hasIn(config, [...targetSegments, 'package_name'])) {
    config = yamlEditService.setIn(config, [...targetSegments, 'package_name'], 'acme');
  }
  const modulePathSegments = [...targetSegments, 'options', 'go_module_path_override'];
  const hasModulePath = [['module_path'], ['production_repo']].some((path) =>
    yamlEditService.hasIn(config, [...targetSegments, ...path]),
  );
  if (!hasModulePath && !yamlEditService.hasIn(config, modulePathSegments)) {
    config = yamlEditService.setIn(
      config,
      modulePathSegments,
      `stainlex.invalid/fixtures/${fixture}`,
    );
  }
  if (isV2) {
    config = yamlEditService.setIn(config, [...targetSegments, 'options', 'enable_v2'], true);
  }
  writeFileSync(configPath, config);
  return buildFixtureModel(stagedDirectory, [goTarget]);
}

/**
 * Builds the naming service the Go module takes, through the real pipeline's modules.
 *
 * @returns the model naming service.
 */
function createModelNamingService(): ModelNamingService {
  const { yamlSourceService } = createSourcePositionsModule();
  return createSdkModelModule(
    createOpenapiModule(yamlSourceService, new NodeRemoteDocumentFetcher(null)),
    createConfigModule(yamlSourceService),
  ).modelNamingService;
}

describe('M5b gate 468: Go vet, build, gofmt and the 1.22 matrix', () => {
  const writtenSdks: string[] = [];
  const { goWriter } = createGoModule(createModelNamingService());

  beforeAll(() => {
    requireGoModuleCache(repositoryRoot);
    rmSync(scratchRoot, { recursive: true, force: true });
    mkdirSync(scratchRoot, { recursive: true });
  });

  afterAll(() => {
    rmSync(scratchRoot, { recursive: true, force: true });
  });

  describe.each(buildVariants)('$name', ({ name: variant, isV2 }) => {
    it.each(fixtureNames)(
      'f23-acceptance-4: %s, when written, vets, builds and is gofmt-canonical',
      async (fixture) => {
        const stagedDirectory = mkdtempSync(join(scratchRoot, `${fixture}-${variant}-source-`));
        const model = await buildStagedModel(fixture, isV2, stagedDirectory);
        if (goWriter.inspect(model).shapes.length > 0) {
          return;
        }
        const sdkDirectory = mkdtempSync(join(scratchRoot, `${fixture}-${variant}-sdk-`));
        for (const file of await goWriter.write(model, { generatorVersion: '0.0.0-test' })) {
          mkdirSync(dirname(join(sdkDirectory, file.path)), { recursive: true });
          writeFileSync(join(sdkDirectory, file.path), file.content);
        }
        writtenSdks.push(`${fixture}@${variant}`);
        const environment = planGoSeed(repositoryRoot).offlineEnv;
        const goExecutable = toolchain.resolve(ToolchainKind.go);

        for (const args of [
          ['vet', './...'],
          ['build', './...'],
        ]) {
          const outcome = await runTool(goExecutable, args, sdkDirectory, environment);
          expect({ args, exitCode: outcome.exitCode, stderr: outcome.stderr }).toEqual({
            args,
            exitCode: 0,
            stderr: '',
          });
        }
        expect(listUnformattedGoFiles(toolchain, sdkDirectory)).toEqual([]);
      },
      goCommandTimeoutMs,
    );
  });

  it('f23-acceptance-4: the fixtures checked are exactly the ones the writer writes', () => {
    expect([...writtenSdks].sort()).toEqual([...writtenFixtureNames]);
  });

  it(
    `f23-acceptance-1 (matrix): conformance on Go ${floorGoVersion}, v2 and v1, has 0 fail and the same exception lists as 463 and 464`,
    async () => {
      requireGoModuleCache(repositoryRoot);
      const vitestPackage = createRequire(import.meta.url).resolve('vitest/package.json');
      const { stdout, stderr } = await execFileText(
        process.execPath,
        [
          join(dirname(vitestPackage), 'vitest.mjs'),
          'run',
          '--project',
          'e2e',
          conformanceSpecPath,
        ],
        {
          cwd: repositoryRoot,
          env: new EnvService().resolveChildEnvironment({
            FORCE_COLOR: '0',
            STAINLEX_MATRIX_GO: floorGoVersion,
          }),
          maxBuffer: 64 * 1024 * 1024,
          timeout: matrixTimeoutMs,
        },
      );

      expect(stripVTControlCharacters(`${stdout}${stderr}`)).toMatch(/Tests\s+4 passed \(4\)/u);
    },
    matrixTimeoutMs,
  );
});
