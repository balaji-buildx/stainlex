import { mkdirSync, mkdtempSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { stainlexVersion } from '@stainlex/core';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { findNpmCli, runTool } from '../../../../test/support/registry-tool-runner.mts';
import { startFakeNpmRegistry } from '../../../../test/support/fake-npm-registry.mts';
import { hostedStainlessIdentifiers } from '../../../../packages/repo/src/constants/hosted-stainless-identifiers.constant.ts';
import { packCli, type IPackedCli } from '../../tools/pack-cli.mjs';
import { buildReleaseManifest } from '../../tools/release-manifest.mjs';
import {
  checkTarball,
  cliTarballBudgetBytes,
  findHostedNames,
  findSecrets,
  readTarball,
  type ITarballEntry,
} from '../../tools/tarball-checks.mjs';

const repositoryRoot = fileURLToPath(new URL('../../../../', import.meta.url));

/** Where the specs pack: inside `apps/cli/release/`, git-ignored, beside the bundle spec's builds. */
const releaseDirectory = fileURLToPath(new URL('../../release/', import.meta.url));

/** npm pack's name for a scoped package: the scope's `@` dropped and its `/` turned into `-`. */
const tarballName = `stainlex-cli-${stainlexVersion}.tgz`;

/**
 * Runs npm with only the variables every child needs, and a user config that is an empty file, so no
 * token or registry setting of the machine's own npm can reach the run.
 *
 * @param cwd - where npm runs.
 * @param args - npm's arguments.
 * @returns npm's combined output; npm exited 0.
 */
async function runIsolatedNpm(cwd: string, args: readonly string[]): Promise<string> {
  const npmScratch = mkdtempSync(join(tmpdir(), 'stainlex-pack-npm-'));
  try {
    const userConfig = join(npmScratch, 'npmrc');
    writeFileSync(userConfig, '');
    const outcome = await runTool(process.execPath, [findNpmCli(), ...args], {
      cwd,
      environment: {
        npm_config_userconfig: userConfig,
        npm_config_cache: join(npmScratch, 'cache'),
      },
      isIsolated: true,
    });
    return outcome.output;
  } finally {
    rmSync(npmScratch, { recursive: true, force: true });
  }
}

/**
 * Packs a one-file package whose file holds every secret shape the check looks for. The values are
 * joined at run time, so this spec's own source never holds a secret-shaped string.
 *
 * @param directory - an empty scratch directory.
 * @returns the packed fixture tarball's path.
 */
async function packPlantedSecretFixture(directory: string): Promise<string> {
  const filler = 'A1b2C3d4E5f6G7h8I9j0K1l2M3n4O5p6Q7r8';
  const planted = [
    ['npm', filler].join('_'),
    ['ghp', filler].join('_'),
    ['AKIA', 'ABCDEFGHIJKLMNOP'].join(''),
    ['xoxb', '1234567890', 'abcdefghij'].join('-'),
    ['https://hooks.slack.com', 'services', 'T0000', 'B0000', 'XXXX'].join('/'),
  ];
  writeFileSync(
    join(directory, 'package.json'),
    JSON.stringify({ name: 'planted-secret', version: '1.0.0' }),
  );
  writeFileSync(join(directory, 'leak.js'), `${planted.join('\n')}\n`);
  await runIsolatedNpm(directory, ['pack', '--ignore-scripts', '--pack-destination', directory]);
  return join(directory, 'planted-secret-1.0.0.tgz');
}

describe('pack-cli', () => {
  let packageDirectory: string;
  let packed: IPackedCli;
  let entries: readonly ITarballEntry[];
  let paths: readonly string[];

  beforeAll(async () => {
    mkdirSync(releaseDirectory, { recursive: true });
    packageDirectory = mkdtempSync(join(releaseDirectory, '.spec-'));
    packed = await packCli(packageDirectory);
    entries = readTarball(packed.tarballPath);
    paths = entries.map((entry) => entry.path);
  }, 180_000);

  afterAll(() => {
    rmSync(packageDirectory, { recursive: true, force: true });
  });

  it('packs one tarball under the size budget', () => {
    const tarballs = readdirSync(packageDirectory).filter((name) => name.endsWith('.tgz'));

    expect(tarballs).toEqual([tarballName]);
    expect(packed.tarballPath).toBe(join(packageDirectory, tarballName));
    expect(packed.packageDirectory).toBe(packageDirectory);
    expect(packed.sizeBytes).toBe(statSync(packed.tarballPath).size);
    expect(packed.sizeBytes).toBeLessThanOrEqual(cliTarballBudgetBytes);
    expect(packed.integrity).toMatch(/^sha512-[A-Za-z0-9+/]+=*$/);
    expect(checkTarball(packed.tarballPath)).toEqual([]);
  });

  it('packs no src, spec, cache or fixture-build file', () => {
    const stray = paths.filter(
      (path) =>
        path.startsWith('package/src/') ||
        basename(path).includes('.spec.') ||
        basename(path).startsWith('.env') ||
        path.split('/').some((segment) => segment === '.cache' || segment === '.fixtures'),
    );

    expect(stray).toEqual([]);
    expect(paths).toContain('package/dist/stainlex.mjs');
    expect(paths).toContain('package/dist/tree/prism/prism.cjs');
    expect(
      paths.some((path) => path.startsWith('package/dist/tree/packages/conformance/fixtures/')),
    ).toBe(true);
    expect(paths.filter((path) => !path.startsWith('package/dist/')).sort()).toEqual([
      'package/LICENSE',
      'package/LICENSE-EXCEPTION',
      'package/README.md',
      'package/npm-shrinkwrap.json',
      'package/package.json',
    ]);
  });

  it('finds no secret pattern in the tarball', () => {
    expect(findSecrets(entries)).toEqual([]);
  });

  it('finds hosted-Stainless names only where the detection constant puts them', () => {
    const bundle = entries.find((entry) => entry.path === 'package/dist/stainlex.mjs');
    const bundleText = bundle?.content.toString('utf8').toLowerCase() ?? '';

    expect(findHostedNames(entries)).toEqual([]);
    // The detection constant is inlined, so the bundle's allowance is in use, not vacuous.
    for (const identifier of hostedStainlessIdentifiers) {
      expect(bundleText, identifier).toContain(identifier);
    }
  });

  it('packs npm-shrinkwrap.json', () => {
    const manifest = buildReleaseManifest(repositoryRoot);
    const readJson = (path: string): string =>
      entries.find((entry) => entry.path === path)?.content.toString('utf8') ?? '';

    expect(readJson('package/npm-shrinkwrap.json')).toBe(
      `${JSON.stringify(manifest.shrinkwrap, null, 2)}\n`,
    );
    expect(readJson('package/package.json')).toBe(
      `${JSON.stringify(manifest.packageJson, null, 2)}\n`,
    );
  });

  it('passes npm publish --dry-run against the fake registry', async () => {
    const registry = await startFakeNpmRegistry();
    try {
      const output = await runIsolatedNpm(packageDirectory, [
        'publish',
        packed.tarballPath,
        '--dry-run',
        '--access',
        'public',
        '--registry',
        `${registry.origin}/`,
      ]);

      expect(output).toContain(`@stainlex/cli@${stainlexVersion}`);
      expect(registry.requests.filter((request) => request.method === 'PUT')).toEqual([]);
    } finally {
      await registry.stop();
    }
  }, 120_000);

  it('fails on a planted secret', async () => {
    const fixtureDirectory = mkdtempSync(join(tmpdir(), 'stainlex-planted-secret-'));
    try {
      const fixture = await packPlantedSecretFixture(fixtureDirectory);
      const secrets = findSecrets(readTarball(fixture));

      expect(secrets).toHaveLength(5);
      expect(secrets.every((problem) => problem.startsWith('package/leak.js: '))).toBe(true);
      expect(checkTarball(fixture)).toEqual(expect.arrayContaining([...secrets]));
    } finally {
      rmSync(fixtureDirectory, { recursive: true, force: true });
    }
  }, 120_000);
});
