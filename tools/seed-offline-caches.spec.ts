import { createHash } from 'node:crypto';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { computeCacheKey, markSeeded, parsePins, requireSeeded } from './lib/seed-cache.mjs';
import {
  computeGoToolchainCacheKey,
  describeGoPlatform,
  listToolchainModules,
  parseModuleGraph,
  planGoSeed,
  renderScratchGoMod,
  requireGoModuleCache,
  requireGoToolchainCache,
  seedCommand as goSeedCommand,
} from './seed-go-modules.mjs';
import {
  computeDenoCacheKey,
  loadDenoPins,
  planDenoSeed,
  requireDenoSeed,
  seedCommand as denoSeedCommand,
  seedDeno,
  verifyLibraryIntegrity,
} from './seed-deno.mjs';
import {
  computePythonCacheKey,
  describePrereleaseInterpreter,
  planPythonSeed,
  renderInstallRequirements,
  requirePythonWheelhouse,
  resolvePythonEnvironment,
  resolveUvExecutable,
  seedCommand as pythonSeedCommand,
} from './seed-python-wheelhouse.mjs';

const repositoryRoot = fileURLToPath(new URL('..', import.meta.url));

describe('parsePins and computeCacheKey', () => {
  it('skips comments and blank lines, and keeps file order', () => {
    expect(parsePins('# note\n\na==1\r\n  b==2  \n')).toEqual(['a==1', 'b==2']);
  });

  it('is a stable SHA-256 that ignores order and changes with any pin', () => {
    const key = computeCacheKey(['a==1', 'b==2']);
    expect(key).toMatch(/^[0-9a-f]{64}$/u);
    expect(computeCacheKey(['b==2', 'a==1'])).toBe(key);
    expect(computeCacheKey(['a==1', 'b==3'])).not.toBe(key);
  });
});

describe('planPythonSeed', () => {
  const scratch = join(repositoryRoot, '..', 'scratch-py');
  const plan = planPythonSeed(repositoryRoot, scratch, undefined, 'uv 0.10.2');

  it('pins pydantic v1 and v2 separately, downloading each pin on its own', () => {
    const pins = plan.requirementFiles.map((file) => file.content);
    expect(pins.some((pin) => pin.startsWith('pydantic==2.12.5 --hash=sha256:'))).toBe(true);
    expect(pins.some((pin) => pin.startsWith('pydantic==1.10.26 --hash=sha256:'))).toBe(true);
    expect(plan.downloadCommands).toHaveLength(plan.requirementFiles.length * 2);
    expect(plan.downloadCommands.every((step) => step.args.includes('--no-deps'))).toBe(true);
  });

  it('hash-checks every pin and pins pip itself exactly', () => {
    expect(
      plan.requirementFiles.every((file) => /--hash=sha256:[0-9a-f]{64}/u.test(file.content)),
    ).toBe(true);
    expect(plan.downloadCommands.every((step) => step.args.includes('--require-hashes'))).toBe(
      true,
    );
    expect(plan.downloadCommands[0]?.args).toContain('pip==24.3.1');
  });

  it('lists both ABIs and both interpreters, installs them repo-local and downloads on each', () => {
    expect(plan.interpreters).toEqual([
      { version: '3.9', abiTag: 'cp39' },
      { version: '3.14', abiTag: 'cp314' },
    ]);
    const environment = resolvePythonEnvironment(repositoryRoot);
    expect(environment).toEqual({
      UV_PYTHON_INSTALL_DIR: join(repositoryRoot, '.cache/uv-python'),
      UV_PYTHON_PREFERENCE: 'only-managed',
    });
    expect(plan.interpreterDirectory).toBe(environment.UV_PYTHON_INSTALL_DIR);
    expect(plan.interpreterInstallCommand.args).toEqual([
      'python',
      'install',
      '--no-bin',
      '--no-registry',
      '3.9',
      '3.14',
    ]);
    expect(plan.interpreterInstallCommand.env).toEqual(environment);
    for (const version of ['3.9', '3.14']) {
      const downloads = plan.downloadCommands.filter((step) => step.args[3] === version);
      expect(downloads).toHaveLength(plan.requirementFiles.length);
      expect(downloads.map((step) => step.env)).toEqual(downloads.map(() => environment));
    }
  });

  it('downloads into .cache/wheelhouse and installs offline, hash-checked, from it', () => {
    expect(plan.wheelhouseDirectory).toBe(join(repositoryRoot, '.cache/wheelhouse'));
    expect(plan.installFlags).toEqual([
      '--offline',
      '--no-index',
      '--require-hashes',
      '--find-links',
      plan.wheelhouseDirectory,
    ]);
    expect(plan.cacheKey).toMatch(/^[0-9a-f]{64}$/u);
  });

  it('gives a different cache key per platform and per architecture', () => {
    const uvVersion = 'uv 0.10.2';
    const windows = computePythonCacheKey(
      repositoryRoot,
      { platform: 'win32', arch: 'x64' },
      uvVersion,
    );
    const linux = computePythonCacheKey(
      repositoryRoot,
      { platform: 'linux', arch: 'x64' },
      uvVersion,
    );
    const linuxArm = computePythonCacheKey(
      repositoryRoot,
      { platform: 'linux', arch: 'arm64' },
      uvVersion,
    );
    expect(new Set([windows, linux, linuxArm]).size).toBe(3);
    expect(
      computePythonCacheKey(repositoryRoot, { platform: 'linux', arch: 'x64' }, uvVersion),
    ).toBe(linux);
  });

  it('gives a different cache key per uv release, which decides the interpreter builds', () => {
    const host = { platform: 'linux', arch: 'x64' };
    expect(computePythonCacheKey(repositoryRoot, host, 'uv 0.8.3')).not.toBe(
      computePythonCacheKey(repositoryRoot, host, 'uv 0.10.2'),
    );
  });

  it('renders install requirements without the other Pydantic major', () => {
    const v2 = renderInstallRequirements(repositoryRoot, 2);
    const v1 = renderInstallRequirements(repositoryRoot, 1);
    expect(v2).toMatch(/^pydantic==2\.12\.5 /mu);
    expect(v2).not.toMatch(/^pydantic==1\./mu);
    expect(v1).toMatch(/^pydantic==1\.10\.26 /mu);
    expect(v1).not.toMatch(/^pydantic(-core)?==2\./mu);
  });
});

describe('planGoSeed', () => {
  const plan = planGoSeed(repositoryRoot);

  it('renders the pins as a scratch go.mod', () => {
    expect(renderScratchGoMod(['example.com/m@v1.2.3'])).toBe(
      'module stainlex.invalid/seed\n\ngo 1.24.0\n\nrequire (\n\texample.com/m v1.2.3\n)\n',
    );
    expect(plan.scratchGoMod).toContain('\tgithub.com/tidwall/gjson v1.18.0\n');
  });

  it('serves the offline build from a file URL proxy over the repo-local cache', () => {
    const { GOPROXY: proxy, ...rest } = plan.offlineEnv;
    expect(proxy).toMatch(/^file:\/\/\/.+\/\.cache\/gomod\/cache\/download$/u);
    expect(rest).toEqual({
      GOMODCACHE: join(repositoryRoot, '.cache/gomod'),
      GOSUMDB: 'off',
      GOFLAGS: '-mod=mod',
      GOWORK: 'off',
      GOTOOLCHAIN: 'local',
    });
    expect(plan.moduleCacheDirectory).toBe(join(repositoryRoot, '.cache/gomod'));
  });

  it('seeds the 1.22.12 and 1.24.0 toolchain modules of the platform, for the file proxy', () => {
    const platform = describeGoPlatform();
    expect(plan.toolchainModules).toEqual([
      `golang.org/toolchain@v0.0.1-go1.22.12.${platform}`,
      `golang.org/toolchain@v0.0.1-go1.24.0.${platform}`,
    ]);
    expect(listToolchainModules({ platform: 'win32', arch: 'x64' })).toEqual([
      'golang.org/toolchain@v0.0.1-go1.22.12.windows-amd64',
      'golang.org/toolchain@v0.0.1-go1.24.0.windows-amd64',
    ]);
    expect(listToolchainModules({ platform: 'linux', arch: 'arm64' })).toEqual([
      'golang.org/toolchain@v0.0.1-go1.22.12.linux-arm64',
      'golang.org/toolchain@v0.0.1-go1.24.0.linux-arm64',
    ]);
  });

  it('keys the module cache by the pins and the go.mod and go.sum pins of the baselines, on every platform', () => {
    const pins = parsePins(
      readFileSync(join(repositoryRoot, 'tools/seeds/go-modules.txt'), 'utf8'),
    );
    const modulePins = plan.baselines.flatMap((entry) => entry.modulePins);
    expect(plan.cacheKey).toBe(computeCacheKey([...pins, ...modulePins]));
    expect(planGoSeed(repositoryRoot, { platform: 'linux', arch: 'arm64' }).cacheKey).toBe(
      plan.cacheKey,
    );
  });

  it('gives the toolchain modules their own key, different per platform and per architecture', () => {
    const windows = computeGoToolchainCacheKey({ platform: 'win32', arch: 'x64' });
    const linux = computeGoToolchainCacheKey({ platform: 'linux', arch: 'x64' });
    const linuxArm = computeGoToolchainCacheKey({ platform: 'linux', arch: 'arm64' });
    expect(new Set([windows, linux, linuxArm]).size).toBe(3);
    expect(computeGoToolchainCacheKey({ platform: 'linux', arch: 'x64' })).toBe(linux);
    expect(plan.toolchainCacheKey).toBe(computeGoToolchainCacheKey());
    expect(plan.toolchainCacheKey).not.toBe(plan.cacheKey);
  });

  it('seeds the three Go parity baselines from their pinned go.mod and go.sum', () => {
    expect(plan.baselines.map((entry) => entry.baseline.fixture)).toEqual([
      'hypeman-go-0.21.0',
      'onebusaway-go-1.16.0',
      'anthropic-sdk-go-1.31.0',
    ]);
    for (const entry of plan.baselines) {
      expect(entry.modulePins.map((pin) => pin.split(':')[1])).toEqual(['go.mod', 'go.sum']);
    }
  });

  it('lists every module@version of the graph, and skips the main module and go', () => {
    const graph = ['main a@v1', 'a@v1 b@v1.2.0', 'a@v1 go@1.24.0', 'b@v1.2.0 c@v0.1.0'].join('\n');
    expect(parseModuleGraph(graph)).toEqual(['a@v1', 'b@v1.2.0', 'c@v0.1.0']);
  });
});

describe('an offline miss', () => {
  let cacheDirectory: string;

  beforeEach(() => {
    cacheDirectory = mkdtempSync(join(tmpdir(), 'stainlex-seed-spec-'));
  });

  afterEach(() => {
    rmSync(cacheDirectory, { recursive: true, force: true });
  });

  it('names the seed command when the cache is empty or was seeded for another key', () => {
    expect(() => requireSeeded(cacheDirectory, 'key-a', 'pnpm seed:x')).toThrow(/`pnpm seed:x`/u);
    mkdirSync(cacheDirectory, { recursive: true });
    markSeeded(cacheDirectory, 'key-b');
    expect(() => requireSeeded(cacheDirectory, 'key-a', 'pnpm seed:x')).toThrow(/key-a/u);
  });

  it('passes once the cache holds the key', () => {
    writeFileSync(join(cacheDirectory, 'unrelated'), '');
    markSeeded(cacheDirectory, 'key-a');
    expect(() => requireSeeded(cacheDirectory, 'key-a', 'pnpm seed:x')).not.toThrow();
  });

  it('keeps the module cache valid when only its key is recorded, and names the seed for the toolchains', () => {
    const root = join(cacheDirectory, 'repo');
    mkdirSync(join(root, 'tools/seeds'), { recursive: true });
    writeFileSync(join(root, 'tools/seeds/go-modules.txt'), 'example.com/m@v1.0.0\n');
    const { moduleCacheDirectory, cacheKey, toolchainCacheKey } = planGoSeed(root);
    mkdirSync(moduleCacheDirectory, { recursive: true });
    markSeeded(moduleCacheDirectory, cacheKey);
    expect(() => requireGoModuleCache(root)).not.toThrow();
    expect(() => requireGoToolchainCache(root)).toThrow(goSeedCommand);
    markSeeded(moduleCacheDirectory, toolchainCacheKey, '.seed-key-toolchains');
    expect(() => requireGoToolchainCache(root)).not.toThrow();
  });

  it('is what the Python and Go requirers raise for an unseeded cache', () => {
    const emptyRoot = join(cacheDirectory, 'repo');
    mkdirSync(join(emptyRoot, 'tools/seeds'), { recursive: true });
    writeFileSync(join(emptyRoot, 'tools/seeds/python-wheels.txt'), 'httpx==0.28.1\n');
    writeFileSync(join(emptyRoot, 'tools/seeds/go-modules.txt'), 'example.com/m@v1.0.0\n');
    expect(() => requirePythonWheelhouse(emptyRoot)).toThrow(pythonSeedCommand);
    expect(() => requireGoModuleCache(emptyRoot)).toThrow(goSeedCommand);
  });

  it('names uv with Toolchain/NotFound, not a raw spawn failure, when the uv it resolves is missing', () => {
    vi.stubEnv('STAINLEX_TOOLCHAIN_UV', join(cacheDirectory, 'no-such-uv'));
    try {
      expect(resolveUvExecutable()).toBe(join(cacheDirectory, 'no-such-uv'));
      expect(() => requirePythonWheelhouse(repositoryRoot)).toThrow(
        'Toolchain/NotFound: uv was not found. Set STAINLEX_TOOLCHAIN_UV',
      );
    } finally {
      vi.unstubAllEnvs();
    }
  });

  it('finds a prerelease seeded interpreter by its directory name, and names the fix', () => {
    const interpreterDirectory = join(cacheDirectory, '.cache/uv-python');
    mkdirSync(join(interpreterDirectory, 'cpython-3.9.23-windows-x86_64-none'), {
      recursive: true,
    });
    mkdirSync(join(interpreterDirectory, 'cpython-3.14.0rc1-windows-x86_64-none'));
    expect(describePrereleaseInterpreter(cacheDirectory, '3.9')).toBeNull();
    expect(describePrereleaseInterpreter(cacheDirectory, '3.14')).toBe(
      'the seeded cpython-3.14.0rc1-windows-x86_64-none is a prerelease that Pydantic v2 cannot run on: upgrade uv, then rerun `pnpm seed:python`',
    );
    rmSync(join(interpreterDirectory, 'cpython-3.14.0rc1-windows-x86_64-none'), {
      recursive: true,
    });
    mkdirSync(join(interpreterDirectory, 'cpython-3.14.3-windows-x86_64-none'));
    expect(describePrereleaseInterpreter(cacheDirectory, '3.14')).toBeNull();
  });

  it('names the Python seed while either the wheelhouse or the interpreters are unseeded', () => {
    const root = join(cacheDirectory, 'repo');
    mkdirSync(join(root, 'tools/seeds'), { recursive: true });
    writeFileSync(join(root, 'tools/seeds/python-wheels.txt'), 'httpx==0.28.1\n');
    const { wheelhouseDirectory, interpreterDirectory, cacheKey } = planPythonSeed(root, root);
    mkdirSync(wheelhouseDirectory, { recursive: true });
    markSeeded(wheelhouseDirectory, cacheKey);
    expect(() => requirePythonWheelhouse(root)).toThrow(
      `The offline cache ${interpreterDirectory} is not seeded`,
    );
    expect(() => requirePythonWheelhouse(root)).toThrow(pythonSeedCommand);
    mkdirSync(interpreterDirectory, { recursive: true });
    markSeeded(interpreterDirectory, cacheKey);
    expect(() => requirePythonWheelhouse(root)).not.toThrow();
  });
});

describe('the Deno seed', () => {
  const pins = loadDenoPins(repositoryRoot);
  const windows = { platform: 'win32', arch: 'x64' };

  it('computes the deno cache key from the pinned version and libraries', () => {
    const key = computeDenoCacheKey(repositoryRoot, windows);
    expect(key).toMatch(/^[0-9a-f]{64}$/u);
    expect(planDenoSeed(repositoryRoot, windows).cacheKey).toBe(key);
    expect(pins.version).toBe('2.9.8');
    expect(pins.libraries.map((library) => library.specifier)).toEqual([
      'npm:chai@4.3.8',
      'npm:moment@2.29.4',
      'npm:underscore@1.13.6',
      'npm:crypto-js@3.1.2',
    ]);
    expect(computeDenoCacheKey(repositoryRoot, { platform: 'linux', arch: 'x64' })).not.toBe(key);
    expect(() => computeDenoCacheKey(repositoryRoot, { platform: 'linux', arch: 'arm64' })).toThrow(
      /not pinned for linux-arm64/u,
    );
  });

  it('plans the pinned zip, the binary under .cache/deno and the DENO_DIR the variable names', () => {
    const plan = planDenoSeed(repositoryRoot, windows, '.cache/deno-dir');
    expect(plan.archiveUrl).toBe(
      'https://github.com/denoland/deno/releases/download/v2.9.8/deno-x86_64-pc-windows-msvc.zip',
    );
    expect(plan.archiveSha256).toBe(
      'cba84b26e0df5ae7f74fc66b86a95b866872a86292ebd84fa1e959927edd93bf',
    );
    expect(plan.executablePath).toBe(join(repositoryRoot, '.cache/deno/deno.exe'));
    expect(plan.denoDirectory).toBe(join(repositoryRoot, '.cache/deno-dir'));
    expect(planDenoSeed(repositoryRoot, { platform: 'linux', arch: 'x64' }).executablePath).toBe(
      join(repositoryRoot, '.cache/deno/deno'),
    );
  });

  it('fails offline with the seed command named', () => {
    const root = mkdtempSync(join(tmpdir(), 'stainlex-seed-deno-spec-'));
    try {
      mkdirSync(join(root, 'tools/seeds'), { recursive: true });
      writeFileSync(join(root, 'tools/seeds/deno.json'), JSON.stringify(pins));
      expect(() => requireDenoSeed(root, windows)).toThrow(denoSeedCommand);
      expect(denoSeedCommand).toBe('pnpm seed:deno');
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });

  it('refuses a binary whose hash differs, installing nothing', async () => {
    const root = mkdtempSync(join(tmpdir(), 'stainlex-seed-deno-spec-'));
    try {
      mkdirSync(join(root, 'tools/seeds'), { recursive: true });
      writeFileSync(join(root, 'tools/seeds/deno.json'), JSON.stringify(pins));
      const tampered = Buffer.from('not the pinned zip');
      const actual = createHash('sha256').update(tampered).digest('hex');
      await expect(seedDeno(root, () => Promise.resolve(tampered), windows)).rejects.toThrow(
        `has SHA-256 ${actual}, not the pinned ${pins.platforms[0]?.sha256 ?? ''}`,
      );
      expect(() => readFileSync(join(root, '.cache/deno/deno.exe'))).toThrow();
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });

  it('refuses a cached library whose integrity differs from its pin', () => {
    const lock = (integrity: string): string =>
      JSON.stringify({
        npm: Object.fromEntries(
          pins.libraries.map((library) => [
            library.specifier.slice('npm:'.length),
            { integrity: library.specifier === 'npm:chai@4.3.8' ? integrity : library.integrity },
          ]),
        ),
      });
    const chai = pins.libraries[0]?.integrity ?? '';
    expect(() => verifyLibraryIntegrity(lock(chai), pins.libraries)).not.toThrow();
    expect(() => verifyLibraryIntegrity(lock('sha512-other'), pins.libraries)).toThrow(
      /npm:chai@4\.3\.8 was cached with integrity sha512-other/u,
    );
  });
});
