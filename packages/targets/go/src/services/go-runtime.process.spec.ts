import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

import { createConfigModule } from '@stainlex/config';
import { createOpenapiModule, NodeRemoteDocumentFetcher } from '@stainlex/openapi';
import { createSdkModelModule } from '@stainlex/sdk-model';
import { createSourcePositionsModule } from '@stainlex/source-positions';
import { type IOutputFile, ToolchainKind } from '@stainlex/writer-kit';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { EnvService, ToolchainService } from '../../../../core/src/index.js';
import { goColdBuildTimeoutMs } from '../../../../../test/support/go-build-limit.mjs';
import { listUnformattedGoFiles } from '../../../../../test/support/gofmt-check.mjs';
import { planGoSeed, requireGoModuleCache } from '../../../../../tools/seed-go-modules.mjs';
import { buildClientCoreSdkContext, buildFixtureModel } from '../../test/fixture-model.js';
import {
  goTestFileSuffix,
  runtimeLayerNames,
  runtimeModulePath,
} from '../constants/go-target.constant.js';
import { GoSurface } from '../enums/go-surface.enum.js';
import { createGoModule } from '../go.module.js';
import { GoClientFileService } from './go-client-file.service.js';
import { GoNamingService } from './go-naming.service.js';
import { GoRuntimeFilesService } from './go-runtime-files.service.js';
import { GoSourceRenderer } from './go-source-renderer.service.js';
import { GoSourceService } from './go-source.service.js';

const repositoryRoot = fileURLToPath(new URL('../../../../../', import.meta.url));
const runtimeDirectory = fileURLToPath(new URL('../../runtime/', import.meta.url));
const clientCoreDirectory = join(repositoryRoot, 'packages/conformance/fixtures/client-core');
const toolchain = new ToolchainService(new EnvService());

/**
 * Runs a Go command in a directory against the seeded module cache, offline.
 *
 * @param directory - the module's root.
 * @param args - the `go` arguments.
 * @returns the command's standard output.
 */
function runGoOffline(directory: string, args: readonly string[]): string {
  return execFileSync(toolchain.resolve(ToolchainKind.go), args, {
    cwd: directory,
    env: new EnvService().resolveChildEnvironment(planGoSeed(repositoryRoot).offlineEnv),
    encoding: 'utf8',
    stdio: 'pipe',
  });
}

/**
 * Writes files under a directory.
 *
 * @param directory - the directory.
 * @param files - the files, by their paths from `directory`.
 */
function writeFiles(directory: string, files: readonly IOutputFile[]): void {
  for (const file of files) {
    mkdirSync(dirname(join(directory, file.path)), { recursive: true });
    writeFileSync(join(directory, file.path), file.content);
  }
}

/**
 * Copies one surface's runtime Go tests into a written SDK, beside the files they test. They are
 * never shipped, so the writer leaves them out; the module path is the SDK's, as in every runtime
 * file.
 *
 * @param sdkDirectory - the written SDK's root.
 * @param modulePath - the SDK's module path.
 * @param surface - the SDK's surface, whose layers' tests are copied.
 */
function copyRuntimeTests(sdkDirectory: string, modulePath: string, surface: GoSurface): void {
  for (const layerName of runtimeLayerNames[surface]) {
    const layerDirectory = join(runtimeDirectory, layerName);
    const tests = readdirSync(layerDirectory, { recursive: true, withFileTypes: true }).filter(
      (entry) => entry.isFile() && entry.name.endsWith(goTestFileSuffix),
    );
    for (const entry of tests) {
      const source = join(entry.parentPath, entry.name);
      writeFiles(sdkDirectory, [
        {
          path: relative(layerDirectory, source),
          content: readFileSync(source, 'utf8')
            .replace(/\r\n/g, '\n')
            .replaceAll(runtimeModulePath, modulePath),
        },
      ]);
    }
  }
}

describe('the Go runtime, compiled and tested offline (M5 tasks 445 and 453)', () => {
  let root: string;
  let v2Directory: string;
  let v1Directory: string;

  beforeAll(async () => {
    requireGoModuleCache(repositoryRoot);
    const { yamlSourceService } = createSourcePositionsModule();
    const { modelNamingService } = createSdkModelModule(
      createOpenapiModule(yamlSourceService, new NodeRemoteDocumentFetcher(null)),
      createConfigModule(yamlSourceService),
    );
    const { goWriter } = createGoModule(modelNamingService);
    const model = await buildFixtureModel(clientCoreDirectory, ['go']);
    root = mkdtempSync(join(tmpdir(), 'stainlex-go-runtime-'));

    // v2: the whole SDK the writer writes.
    v2Directory = join(root, 'client-core-v2');
    const v2Context = goWriter.buildSdkContext(model, '0.0.0-test');
    writeFiles(v2Directory, await goWriter.write(model, { generatorVersion: '0.0.0-test' }));
    copyRuntimeTests(v2Directory, v2Context.modulePath, GoSurface.v2);

    // v1: go.mod, the version, aliases.go and the runtime. The v1 types and services are tasks 454
    // and 455, so no resource file is written.
    v1Directory = join(root, 'client-core-v1');
    // The writer's own surface selection picks v1 for the fixture without `enable_v2` (task 444).
    const v1Context = await buildClientCoreSdkContext(repositoryRoot, GoSurface.v1);
    const goSourceService = new GoSourceService();
    const clientFiles = new GoClientFileService(
      new GoNamingService(modelNamingService),
      goSourceService,
      new GoSourceRenderer(goSourceService),
    );
    writeFiles(v1Directory, [
      clientFiles.buildGoModFile(v1Context),
      clientFiles.buildVersionFile(v1Context),
      clientFiles.buildAliasesFile(v1Context),
      ...new GoRuntimeFilesService(goSourceService).listFiles(
        v1Context,
        clientFiles.buildSlots(v1Context),
      ),
    ]);
    copyRuntimeTests(v1Directory, v1Context.modulePath, GoSurface.v1);
  });

  afterAll(() => {
    rmSync(root, { recursive: true, force: true });
  });

  it('is gofmt-canonical on both surfaces, tests included', () => {
    expect(listUnformattedGoFiles(toolchain, v2Directory)).toEqual([]);
    expect(listUnformattedGoFiles(toolchain, v1Directory)).toEqual([]);
  });

  it('declares go 1.22 on v1, as O does', () => {
    expect(readFileSync(join(v1Directory, 'go.mod'), 'utf8')).toContain('\ngo 1.22\n');
  });

  it.each([
    ['v2', (): string => v2Directory],
    ['v1', (): string => v1Directory],
  ])('builds and vets on %s', { timeout: goColdBuildTimeoutMs }, (_surface, resolveDirectory) => {
    expect(() => runGoOffline(resolveDirectory(), ['build', './...'])).not.toThrow();
    expect(() => runGoOffline(resolveDirectory(), ['vet', './...'])).not.toThrow();
  });

  it(
    'passes its v2 Go unit tests: retry delays, retry statuses, attempts, headers and debug-log redaction',
    { timeout: goColdBuildTimeoutMs },
    () => {
      const output = runGoOffline(v2Directory, [
        'test',
        '-count=1',
        '-v',
        './internal/requestconfig/',
        './option/',
      ]);

      expect(output).toContain('--- PASS: TestRetryDelayUsesRetryAfterSecondsWithNoUpperBound');
      expect(output).toContain('--- PASS: TestRetryDelayFloorsANegativeRetryAfterAtZero');
      expect(output).toContain('--- PASS: TestExecuteMakesThreeAttemptsOnTwoRetries');
      expect(output).toContain('--- PASS: TestLogRequestHidesSensitiveHeadersAndKeepsTheRequest');
      expect(output).not.toContain('--- FAIL');
    },
  );

  it(
    'passes its v1 Go unit tests: the param.Field null, raw and value round trip, and the v1 codecs',
    { timeout: goColdBuildTimeoutMs },
    () => {
      const output = runGoOffline(v1Directory, ['test', '-count=1', '-v', './...']);

      expect(output).toContain('--- PASS: TestParamFieldRoundTripsNullRawAndValue');
      expect(output).toContain('--- PASS: TestExecuteMakesThreeAttemptsOnTwoRetries');
      expect(output).not.toContain('--- FAIL');
    },
  );
});
