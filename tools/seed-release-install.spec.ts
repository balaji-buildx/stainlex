import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { denoPins, type IDenoPins } from '@stainlex/monitor';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import type { IToolchainPackageLock } from '../apps/action/tools/toolchain-lockfile.mjs';
import type {
  IReleaseInstallSeedDependencies,
  ISeedCommand,
  ISeedHost,
} from './interfaces/seed-plan.interface.ts';
import { markSeeded } from './lib/seed-cache.mjs';
import {
  computeReleaseInstallCacheKey,
  planReleaseInstallSeed,
  requireReleaseInstallSeed,
  seedCommand,
  seedReleaseInstall,
} from './seed-release-install.mjs';

const windowsHost: ISeedHost = { platform: 'win32', arch: 'x64' };
const linuxHost: ISeedHost = { platform: 'linux', arch: 'x64' };
const windowsZip = Buffer.from('windows zip');
const linuxZip = Buffer.from('linux zip');
const leftPadTarball = Buffer.from('left-pad tarball');
/** A live packument of left-pad: other versions and a moving `time`, with the locked 1.3.0 among them. */
function toLivePackument(integrity: string, publishedCount: number): Buffer {
  const laterVersions = Object.fromEntries(
    Array.from({ length: publishedCount }, (_, count) => [
      `9.0.${String(count)}`,
      { name: 'left-pad', version: `9.0.${String(count)}` },
    ]),
  );
  const lockedVersion = {
    version: '1.3.0',
    name: 'left-pad',
    dist: {
      tarball: 'https://registry.npmjs.org/left-pad/-/left-pad-1.3.0.tgz',
      integrity,
      shasum: 'x',
    },
  };
  return Buffer.from(
    JSON.stringify({
      name: 'left-pad',
      versions: { ...laterVersions, '1.3.0': lockedVersion },
      time: { now: publishedCount },
    }),
  );
}

const leftPadPackument = toLivePackument(toIntegrity(leftPadTarball), 0);

/** The SRI value npm and Deno record for some bytes. */
function toIntegrity(bytes: Buffer): string {
  return `sha512-${createHash('sha512').update(bytes).digest('base64')}`;
}

/** A shrinkwrap holding the given packages, each by its `node_modules` path and integrity. */
function toShrinkwrap(packages: Readonly<Record<string, string>>): IToolchainPackageLock {
  return {
    name: '@stainlex/cli',
    version: '0.1.0',
    lockfileVersion: 3,
    requires: true,
    packages: {
      '': { name: '@stainlex/cli', version: '0.1.0' },
      ...Object.fromEntries(
        Object.entries(packages).map(([path, integrity]) => [
          path,
          { version: '1.0.0', integrity },
        ]),
      ),
    },
  };
}

/** The real pins with the two zips and the lock replaced by ones whose bytes the spec holds. */
function toFakePins(): IDenoPins {
  return {
    ...denoPins,
    platforms: [
      {
        platform: 'win32',
        arch: 'x64',
        asset: 'deno-win.zip',
        sha256: createHash('sha256').update(windowsZip).digest('hex'),
      },
      {
        platform: 'linux',
        arch: 'x64',
        asset: 'deno-linux.zip',
        sha256: createHash('sha256').update(linuxZip).digest('hex'),
      },
    ],
    lock: {
      version: '5',
      specifiers: {},
      npm: { 'left-pad@1.3.0': { integrity: toIntegrity(leftPadTarball) } },
    },
  };
}

const shrinkwrap = toShrinkwrap({ 'node_modules/a': 'sha512-aaa', 'node_modules/b': 'sha512-bbb' });

describe('the release install seed', () => {
  let root: string;

  beforeEach(() => {
    root = mkdtempSync(join(tmpdir(), 'stainlex-seed-release-install-spec-'));
  });

  afterEach(() => {
    rmSync(root, { recursive: true, force: true });
  });

  /** Fakes for everything that would reach outside this process. */
  function toDependencies(
    installedPackages: Readonly<Record<string, string>>,
    served: Readonly<Record<string, Buffer>>,
  ): IReleaseInstallSeedDependencies {
    return {
      download: (url): Promise<Buffer> => {
        const body = served[url];
        return body === undefined
          ? Promise.reject(new Error(`unexpected GET ${url}`))
          : Promise.resolve(body);
      },
      packCli: (outDirectory: string): ReturnType<IReleaseInstallSeedDependencies['packCli']> => {
        mkdirSync(outDirectory, { recursive: true });
        return Promise.resolve({ packageDirectory: outDirectory });
      },
      runInstall: (step: ISeedCommand): void => {
        mkdirSync(join(step.cwd, 'node_modules'), { recursive: true });
        writeFileSync(
          join(step.cwd, 'node_modules', '.package-lock.json'),
          JSON.stringify(toShrinkwrap(installedPackages)),
        );
      },
      host: windowsHost,
      pins: toFakePins(),
      shrinkwrap,
    };
  }

  const served: Readonly<Record<string, Buffer>> = {
    [`${denoPins.releaseUrl}/deno-win.zip`]: windowsZip,
    [`${denoPins.releaseUrl}/deno-linux.zip`]: linuxZip,
    'https://registry.npmjs.org/left-pad/-/left-pad-1.3.0.tgz': leftPadTarball,
    'https://registry.npmjs.org/left-pad': leftPadPackument,
  };

  it('keys the seed on the shrinkwrap, the Deno pins and the lock', () => {
    const pins = toFakePins();
    const key = computeReleaseInstallCacheKey(shrinkwrap, windowsHost, pins);

    expect(key).toMatch(/^[0-9a-f]{64}$/u);
    expect(computeReleaseInstallCacheKey(shrinkwrap, windowsHost, pins)).toBe(key);
    expect(
      computeReleaseInstallCacheKey(
        toShrinkwrap({ 'node_modules/a': 'sha512-aaa' }),
        windowsHost,
        pins,
      ),
    ).not.toBe(key);
    expect(
      computeReleaseInstallCacheKey(shrinkwrap, windowsHost, { ...pins, version: '2.9.9' }),
    ).not.toBe(key);
    expect(
      computeReleaseInstallCacheKey(shrinkwrap, windowsHost, {
        ...pins,
        lock: { ...pins.lock, npm: {} },
      }),
    ).not.toBe(key);
    expect(
      computeReleaseInstallCacheKey(shrinkwrap, { platform: 'darwin', arch: 'arm64' }, denoPins),
    ).not.toBe(computeReleaseInstallCacheKey(shrinkwrap, linuxHost, denoPins));
  });

  it('plans this host and linux-x64 once each, and every package of the lock', () => {
    const plan = planReleaseInstallSeed(root, linuxHost, denoPins, shrinkwrap);

    expect(plan.archives.map((archive) => archive.asset)).toEqual([
      'deno-x86_64-unknown-linux-gnu.zip',
    ]);
    expect(plan.registryPackages).toHaveLength(Object.keys(denoPins.lock.npm).length);
    expect(plan.registryPackages[0]?.tarballUrl).toMatch(
      /^https:\/\/registry\.npmjs\.org\/[^/]+\/-\/.+\.tgz$/u,
    );
  });

  it('refuses a seeded tarball whose integrity differs from the lock', async () => {
    const tampered = {
      ...served,
      'https://registry.npmjs.org/left-pad/-/left-pad-1.3.0.tgz': Buffer.from('other'),
    };

    await expect(
      seedReleaseInstall(root, toDependencies({ 'node_modules/a': 'sha512-aaa' }, tampered)),
    ).rejects.toThrow(/left-pad@1\.3\.0 has integrity .* not the locked /u);
    expect(existsSync(join(root, '.cache/deno-registry/.seed-key'))).toBe(false);
  });

  it('refuses an install whose packages differ from the shrinkwrap', async () => {
    await expect(
      seedReleaseInstall(root, toDependencies({ 'node_modules/a': 'sha512-other' }, served)),
    ).rejects.toThrow(/a@1\.0\.0: installed sha512-other, locked sha512-aaa/u);
  });

  it('fills the npm cache with npm ci in the packed package, never by installing the tarball', async () => {
    const steps: ISeedCommand[] = [];
    const dependencies = toDependencies({ 'node_modules/a': 'sha512-aaa' }, served);

    await seedReleaseInstall(root, {
      ...dependencies,
      runInstall: (step: ISeedCommand): void => {
        steps.push(step);
        dependencies.runInstall(step);
      },
    });

    expect(steps).toHaveLength(1);
    expect(steps[0]?.args.slice(0, 3)).toEqual(['ci', '--cache', join(root, '.cache/npm-release')]);
    expect(steps[0]?.args).not.toContain('install');
    expect(steps[0]?.args).toContain('https://registry.npmjs.org/');
    expect(steps[0]?.cwd).toMatch(/package$/u);
  });

  it('names pnpm seed:release-install when the seed is missing', async () => {
    const dependencies = toDependencies({ 'node_modules/a': 'sha512-aaa' }, served);
    const call = (): void => {
      requireReleaseInstallSeed(root, windowsHost, dependencies.pins, shrinkwrap);
    };

    expect(seedCommand).toBe('pnpm seed:release-install');
    expect(call).toThrow(/Run `pnpm seed:release-install` once, online/u);

    const key = await seedReleaseInstall(root, dependencies);
    expect(call).not.toThrow();
    expect(readFileSync(join(root, '.cache/deno-archive/deno-win.zip'))).toEqual(windowsZip);
    expect(readFileSync(join(root, '.cache/deno-archive/deno-linux.zip'))).toEqual(linuxZip);
    expect(readFileSync(join(root, '.cache/deno-registry/left-pad/-/left-pad-1.3.0.tgz'))).toEqual(
      leftPadTarball,
    );
    expect(
      JSON.parse(readFileSync(join(root, '.cache/deno-registry/left-pad/packument.json'), 'utf8')),
    ).toEqual({
      name: 'left-pad',
      'dist-tags': { latest: '1.3.0' },
      versions: {
        '1.3.0': {
          name: 'left-pad',
          version: '1.3.0',
          dist: {
            integrity: toIntegrity(leftPadTarball),
            tarball: 'left-pad/-/left-pad-1.3.0.tgz',
          },
        },
      },
    });

    markSeeded(join(root, '.cache/npm-release'), 'a-stale-key');
    expect(call).toThrow(new RegExp(`seeded for key ${key}`, 'u'));
  });

  it('refuses a packument whose locked version has another integrity or is missing', async () => {
    const wrongIntegrity = {
      ...served,
      'https://registry.npmjs.org/left-pad': toLivePackument('sha512-other', 0),
    };
    const noLockedVersion = {
      ...served,
      'https://registry.npmjs.org/left-pad': Buffer.from('{"name":"left-pad","versions":{}}'),
    };
    const run = (body: Readonly<Record<string, Buffer>>): Promise<string> =>
      seedReleaseInstall(root, toDependencies({ 'node_modules/a': 'sha512-aaa' }, body));

    await expect(run(wrongIntegrity)).rejects.toThrow(
      /gives 1\.3\.0 integrity sha512-other, not the locked /u,
    );
    await expect(run(noLockedVersion)).rejects.toThrow(/does not list the locked version 1\.3\.0/u);
    expect(existsSync(join(root, '.cache/deno-registry/.seed-key'))).toBe(false);
  });

  it('keeps byte-identical packuments across runs while the live packument grows', async () => {
    const packumentPath = join(root, '.cache/deno-registry/left-pad/packument.json');
    const run = (publishedCount: number): Promise<string> =>
      seedReleaseInstall(
        root,
        toDependencies(
          { 'node_modules/a': 'sha512-aaa' },
          {
            ...served,
            'https://registry.npmjs.org/left-pad': toLivePackument(
              toIntegrity(leftPadTarball),
              publishedCount,
            ),
          },
        ),
      );

    await run(0);
    const first = readFileSync(packumentPath);
    await run(5);
    const second = readFileSync(packumentPath);

    expect(second.equals(first)).toBe(true);
    expect(first.toString('utf8')).not.toContain('\r');
    expect(first.toString('utf8').endsWith('}\n')).toBe(true);
  });
});
