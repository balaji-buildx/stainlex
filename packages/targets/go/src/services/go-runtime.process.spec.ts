import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

import { createConfigModule } from '@stainlex/config';
import { createOpenapiModule, NodeRemoteDocumentFetcher } from '@stainlex/openapi';
import { createSdkModelModule } from '@stainlex/sdk-model';
import { createSourcePositionsModule } from '@stainlex/source-positions';
import { ToolchainKind } from '@stainlex/writer-kit';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { EnvService, ToolchainService } from '../../../../core/src/index.js';
import { goColdBuildTimeoutMs } from '../../../../../test/support/go-build-limit.mjs';
import { listUnformattedGoFiles } from '../../../../../test/support/gofmt-check.mjs';
import { planGoSeed, requireGoModuleCache } from '../../../../../tools/seed-go-modules.mjs';
import { buildFixtureModel } from '../../test/fixture-model.js';
import {
  goTestFileSuffix,
  runtimeLayerNames,
  runtimeModulePath,
} from '../constants/go-target.constant.js';
import { createGoModule } from '../go.module.js';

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
 * Copies the runtime's own Go tests into a written SDK, beside the files they test. They are never
 * shipped, so the writer leaves them out; the module path is the SDK's, as in every runtime file.
 *
 * @param sdkDirectory - the written SDK's root.
 * @param modulePath - the SDK's module path.
 */
function copyRuntimeTests(sdkDirectory: string, modulePath: string): void {
  for (const layerName of runtimeLayerNames) {
    const layerDirectory = join(runtimeDirectory, layerName);
    const tests = readdirSync(layerDirectory, { recursive: true, withFileTypes: true }).filter(
      (entry) => entry.isFile() && entry.name.endsWith(goTestFileSuffix),
    );
    for (const entry of tests) {
      const source = join(entry.parentPath, entry.name);
      const target = join(sdkDirectory, relative(layerDirectory, source));
      mkdirSync(dirname(target), { recursive: true });
      writeFileSync(
        target,
        readFileSync(source, 'utf8')
          .replace(/\r\n/g, '\n')
          .replaceAll(runtimeModulePath, modulePath),
      );
    }
  }
}

describe('the Go common runtime, compiled and tested offline (M5 task 445)', () => {
  let root: string;
  let sdkDirectory: string;

  beforeAll(async () => {
    requireGoModuleCache(repositoryRoot);
    const { yamlSourceService } = createSourcePositionsModule();
    const { modelNamingService } = createSdkModelModule(
      createOpenapiModule(yamlSourceService, new NodeRemoteDocumentFetcher(null)),
      createConfigModule(yamlSourceService),
    );
    const { goWriter } = createGoModule(modelNamingService);
    const model = await buildFixtureModel(clientCoreDirectory, ['go']);
    const files = await goWriter.write(model, { generatorVersion: '0.0.0-test' });
    root = mkdtempSync(join(tmpdir(), 'stainlex-go-runtime-'));
    sdkDirectory = join(root, 'client-core');
    for (const file of files) {
      mkdirSync(dirname(join(sdkDirectory, file.path)), { recursive: true });
      writeFileSync(join(sdkDirectory, file.path), file.content);
    }
    copyRuntimeTests(sdkDirectory, goWriter.buildSdkContext(model, '0.0.0-test').modulePath);
  });

  afterAll(() => {
    rmSync(root, { recursive: true, force: true });
  });

  it('is gofmt-canonical, tests included', () => {
    expect(listUnformattedGoFiles(toolchain, sdkDirectory)).toEqual([]);
  });

  it('builds and vets', { timeout: goColdBuildTimeoutMs }, () => {
    expect(() => runGoOffline(sdkDirectory, ['build', './...'])).not.toThrow();
    expect(() => runGoOffline(sdkDirectory, ['vet', './...'])).not.toThrow();
  });

  it(
    'passes its Go unit tests: retry delays, retry statuses, attempts, headers and debug-log redaction',
    {
      timeout: goColdBuildTimeoutMs,
    },
    () => {
      const output = runGoOffline(sdkDirectory, [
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
});
