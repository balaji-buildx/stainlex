import { cpSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { goColdBuildTimeoutMs } from '../../../../../test/support/go-build-limit.mjs';
import {
  goToolchainVersions,
  requireGoModuleCache,
  requireGoToolchainCache,
} from '../../../../../tools/seed-go-modules.mjs';
import { vendorRuntimeModulePath } from '../../../../../tools/vendor-go-json.mjs';
import { runGoOffline } from '../../test/go-process.js';
import { runtimeModulePath } from '../constants/go-target.constant.js';

const repositoryRoot = fileURLToPath(new URL('../../../../../', import.meta.url));
const vendoredDirectory = fileURLToPath(
  new URL('../../runtime/v2/internal/encoding/json/', import.meta.url),
);

/** The oldest seeded toolchain, the declared-version run below Go 1.24 (`go1.22.12`). */
const oldestToolchain = `go${goToolchainVersions[0]}`;

/** Runs `go` on the oldest seeded toolchain rather than the local one. */
const oldestToolchainEnvironment = { GOTOOLCHAIN: oldestToolchain };

describe('the vendored encoding/json on Go 1.22.12, below Go 1.24 (M5 task 447)', () => {
  let moduleDirectory: string;

  beforeAll(() => {
    requireGoModuleCache(repositoryRoot);
    requireGoToolchainCache(repositoryRoot);
    // The package alone, with its shim tests, in a module that declares the SDKs' default `go 1.22`.
    moduleDirectory = mkdtempSync(join(tmpdir(), 'stainlex-go-json-'));
    cpSync(vendoredDirectory, join(moduleDirectory, 'internal/encoding/json'), { recursive: true });
    writeFileSync(join(moduleDirectory, 'go.mod'), `module ${runtimeModulePath}\n\ngo 1.22\n`);
  });

  afterAll(() => {
    rmSync(moduleDirectory, { recursive: true, force: true });
  });

  it('names its import paths by the runtime module path the writer renames per SDK', () => {
    expect(vendorRuntimeModulePath).toBe(runtimeModulePath);
  });

  it('runs on the seeded toolchain, offline', { timeout: goColdBuildTimeoutMs }, async () => {
    const version = await runGoOffline(moduleDirectory, ['version'], oldestToolchainEnvironment);
    expect(version).toContain(`${oldestToolchain} `);
  });

  it('builds and vets', { timeout: goColdBuildTimeoutMs }, async () => {
    await expect(
      runGoOffline(moduleDirectory, ['build', './...'], oldestToolchainEnvironment),
    ).resolves.toBeTypeOf('string');
    await expect(
      runGoOffline(moduleDirectory, ['vet', './...'], oldestToolchainEnvironment),
    ).resolves.toBeTypeOf('string');
  });

  it(
    'passes a shim test each: omitzero, the sentinel null, skip-compaction (and turning it off), the time format, the TimeMarshaler hook and its MarshalerError, and map-key overflow',
    { timeout: goColdBuildTimeoutMs },
    async () => {
      const output = await runGoOffline(
        moduleDirectory,
        [
          'test',
          '-count=1',
          '-v',
          '-run',
          'OmitZero|Sentinel|SkipCompaction|TimeFields|TimeMarshaler|MapKeyOverflow',
          './...',
        ],
        oldestToolchainEnvironment,
      );

      expect(output).toContain('--- PASS: TestOmitZeroOmitsAZeroStruct');
      expect(output).toContain('--- PASS: TestSentinelNullEncodesAsNull');
      expect(output).toContain('--- PASS: TestSkipCompactionKeepsRawSpacing');
      expect(output).toContain('--- PASS: TestTimeFieldsUseTheirFormatTag');
      expect(output).toContain('--- PASS: TestTimeMarshalerSeesTheFieldLayout');
      expect(output).toContain('--- PASS: TestTimeMarshalerInvalidOutputIsAMarshalerError');
      expect(output).toContain('--- PASS: TestSkipCompactionFalseTurnsCompactionBackOn');
      expect(output).toContain('--- PASS: TestMapKeyOverflowIsRefused');
      expect(output).not.toContain('--- FAIL');
    },
  );
});
