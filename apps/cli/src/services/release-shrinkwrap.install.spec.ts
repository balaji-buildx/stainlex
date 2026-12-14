import { createHash } from 'node:crypto';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import {
  buildToolchainProject,
  type IToolchainPackageLock,
} from '../../../action/tools/toolchain-lockfile.mjs';
import { findNpmCli } from '../../../../tools/lib/npm-cli.mjs';
import type {
  IFakeRegistry,
  IRegistryReply,
} from '../../../../test/support/interfaces/i-registry-fakes.js';
import { runTool } from '../../../../test/support/registry-tool-runner.mts';
import {
  notFoundReply,
  startRegistryServer,
  toJsonReply,
} from '../../../../test/support/registry-fake-server.mts';

// Proves, offline, that npm installs the published CLI's tree from the shrinkwrap `buildToolchainProject`
// writes, and pins the npm rule the release blocker came from (release 0.1, R1.6): npm honours a
// dependency's `npm-shrinkwrap.json` only when the registry's packument flags the version
// `_hasShrinkwrap: true` (registry.npmjs.org sets it at publish when the tarball holds the file). npm
// itself never sets the flag, so an install from a local tarball resolves the dependencies afresh.
//
// The fixture: `@fixture/app` depends on `fixture-mid@1.0.0`, which asks for `fixture-leaf@^1.0.0`. The
// lock pins the leaf at 1.0.0 while the registry also holds 1.1.0, so a fresh resolution picks 1.1.0.

/** One package version the fake registry serves: its manifest and its tarball's bytes. */
interface IServedVersion {
  readonly manifest: IFixtureManifest;
  readonly tarball: Buffer;
  /** Whether the tarball holds `npm-shrinkwrap.json`, which registry.npmjs.org flags as `_hasShrinkwrap`. */
  readonly hasShrinkwrap: boolean;
}

/** Where a served version's tarball is and what it hashes to, as a packument's `dist` gives it. */
interface IServedDist {
  readonly tarball: string;
  readonly integrity: string;
}

/** One version of a served packument: the manifest, the registry's shrinkwrap flag and its `dist`. */
interface IServedVersionDocument extends IFixtureManifest {
  readonly _hasShrinkwrap: boolean;
  readonly dist: IServedDist;
}

/** The one field of an `npm pack --json` report entry this spec reads. */
interface INpmPackReport {
  readonly filename: string;
}

/** A fixture package's `package.json`. */
interface IFixtureManifest {
  readonly name: string;
  readonly version: string;
  readonly dependencies?: Readonly<Record<string, string>>;
}

/** The fixture leaf versions, the one the lock pins first. */
const leafVersions = ['1.0.0', '1.1.0'];

let scratch = '';
let registry: IFakeRegistry;
let appTarball = '';
let shrinkwrap: IToolchainPackageLock;
const served = new Map<string, IServedVersion[]>();

/**
 * Runs npm with an empty user config, a private cache and the fake registry, so neither the machine's
 * npm settings nor the network reach the run.
 *
 * @param cwd - where npm runs.
 * @param args - npm's arguments.
 * @returns npm's combined output; npm exited 0.
 */
async function runIsolatedNpm(cwd: string, args: readonly string[]): Promise<string> {
  const outcome = await runTool(process.execPath, [findNpmCli(), ...args], {
    cwd,
    environment: {
      npm_config_userconfig: join(scratch, 'npmrc'),
      npm_config_cache: join(scratch, 'cache'),
      npm_config_registry: `${registry.origin}/`,
      npm_config_audit: 'false',
      npm_config_fund: 'false',
      npm_config_update_notifier: 'false',
    },
    isIsolated: true,
  });
  return outcome.output;
}

/**
 * Packs one fixture package and records it for the fake registry.
 *
 * @param manifest - its `package.json`.
 * @param extraFiles - other files to pack beside it, by name.
 * @returns the tarball's path.
 */
async function packFixture(
  manifest: IFixtureManifest,
  extraFiles: ReadonlyMap<string, string> = new Map(),
): Promise<string> {
  const directory = join(
    scratch,
    'packages',
    `${manifest.name.replace('/', '-')}-${manifest.version}`,
  );
  mkdirSync(directory, { recursive: true });
  writeFileSync(join(directory, 'package.json'), `${JSON.stringify(manifest, null, 2)}\n`);
  for (const [name, text] of extraFiles) {
    writeFileSync(join(directory, name), text);
  }
  const report = await runIsolatedNpm(directory, ['pack', '--json', '--ignore-scripts']);
  const [packed] = JSON.parse(report.slice(report.indexOf('['))) as INpmPackReport[];
  const tarballPath = join(directory, packed?.filename ?? '');
  served.set(manifest.name, [
    ...(served.get(manifest.name) ?? []),
    {
      manifest,
      tarball: readFileSync(tarballPath),
      hasShrinkwrap: extraFiles.has('npm-shrinkwrap.json'),
    },
  ]);
  return tarballPath;
}

/** A tarball's SRI integrity, as the registry and `pnpm-lock.yaml` give it. */
function toIntegrity(tarball: Buffer): string {
  return `sha512-${createHash('sha512').update(tarball).digest('base64')}`;
}

/**
 * Answers the fake registry's routes: `/<name>` is the packument, `/-/<name>/<index>.tgz` a tarball.
 * Each version carries `_hasShrinkwrap` as registry.npmjs.org computes it: whether the tarball holds
 * `npm-shrinkwrap.json`.
 */
function answerRegistry(target: string): IRegistryReply {
  const path = decodeURIComponent(target.split('?')[0] ?? '');
  const tarballRoute = /^\/-\/(?<name>.+)\/(?<index>\d+)\.tgz$/.exec(path)?.groups;
  if (tarballRoute !== undefined) {
    const version = served.get(tarballRoute.name ?? '')?.[Number(tarballRoute.index)];
    return version === undefined
      ? notFoundReply
      : { status: 200, contentType: 'application/octet-stream', body: version.tarball };
  }
  const name = path.slice(1);
  const versions = served.get(name);
  if (versions === undefined) {
    return notFoundReply;
  }
  const entries = versions.map(
    ({ manifest, tarball, hasShrinkwrap }, index): [string, IServedVersionDocument] => [
      manifest.version,
      {
        ...manifest,
        _hasShrinkwrap: hasShrinkwrap,
        dist: {
          tarball: `${registry.origin}/-/${name}/${String(index)}.tgz`,
          integrity: toIntegrity(tarball),
        },
      },
    ],
  );
  const latest = versions.at(-1)?.manifest.version ?? '';
  return toJsonReply(200, { name, 'dist-tags': { latest }, versions: Object.fromEntries(entries) });
}

/**
 * Writes the `pnpm-lock.yaml` the fixture app is tested with: the mid package, and the leaf at its
 * first version.
 *
 * @returns the fake repository root.
 */
function writeFixtureLockfile(): string {
  const repositoryRoot = join(scratch, 'repository');
  mkdirSync(repositoryRoot, { recursive: true });
  const integrityOf = (name: string): string =>
    toIntegrity(served.get(name)?.[0]?.tarball ?? Buffer.alloc(0));
  writeFileSync(
    join(repositoryRoot, 'pnpm-lock.yaml'),
    [
      "lockfileVersion: '9.0'",
      'importers:',
      '  .:',
      '    dependencies:',
      '      fixture-mid: { specifier: 1.0.0, version: 1.0.0 }',
      'packages:',
      `  fixture-mid@1.0.0: { resolution: { integrity: ${integrityOf('fixture-mid')} } }`,
      `  fixture-leaf@1.0.0: { resolution: { integrity: ${integrityOf('fixture-leaf')} } }`,
      'snapshots:',
      '  fixture-mid@1.0.0: { dependencies: { fixture-leaf: 1.0.0 } }',
      '  fixture-leaf@1.0.0: {}',
      '',
    ].join('\n'),
  );
  return repositoryRoot;
}

/**
 * Installs a spec into a fresh project and reads the lockfile npm wrote.
 *
 * @param name - the project directory's name.
 * @param spec - what `npm install` is given.
 * @returns the project's `package-lock.json`.
 */
async function installInto(name: string, spec: string): Promise<IToolchainPackageLock> {
  const project = join(scratch, name);
  mkdirSync(project, { recursive: true });
  writeFileSync(join(project, 'package.json'), '{"name":"consumer","version":"1.0.0"}\n');
  await runIsolatedNpm(project, ['install', '--ignore-scripts', spec]);
  return JSON.parse(
    readFileSync(join(project, 'package-lock.json'), 'utf8'),
  ) as IToolchainPackageLock;
}

describe('the release shrinkwrap under a real npm install', () => {
  beforeAll(async () => {
    scratch = mkdtempSync(join(tmpdir(), 'stainlex-shrinkwrap-'));
    writeFileSync(join(scratch, 'npmrc'), '');
    registry = await startRegistryServer((_method, target) => answerRegistry(target));
    for (const version of leafVersions) {
      await packFixture({ name: 'fixture-leaf', version });
    }
    await packFixture({
      name: 'fixture-mid',
      version: '1.0.0',
      dependencies: { 'fixture-leaf': '^1.0.0' },
    });
    const project = buildToolchainProject(writeFixtureLockfile(), {
      name: '@fixture/app',
      version: '1.0.0',
      isPrivate: false,
      packageNames: ['fixture-mid'],
    });
    shrinkwrap = project.packageLock;
    appTarball = await packFixture(
      project.packageJson,
      new Map([['npm-shrinkwrap.json', `${JSON.stringify(shrinkwrap, null, 2)}\n`]]),
    );
  });

  afterAll(async () => {
    await registry.stop();
    rmSync(scratch, { recursive: true, force: true });
  });

  it('installs exactly the shrinkwrap tree from a registry that flags it', async () => {
    const lock = await installInto('from-registry', '@fixture/app@1.0.0');
    const appPath = 'node_modules/@fixture/app';
    expect(lock.packages[appPath]).toMatchObject({ hasShrinkwrap: true });
    const installed = Object.entries(lock.packages)
      .filter(([path]) => path.startsWith(`${appPath}/`))
      .map(([path, entry]) => [path.slice(appPath.length + 1), entry.version, entry.integrity]);
    const locked = Object.entries(shrinkwrap.packages)
      .filter(([path]) => path !== '')
      .map(([path, entry]) => [path, entry.version, entry.integrity]);
    expect(installed).toEqual(locked);
    expect(lock.packages[`${appPath}/node_modules/fixture-leaf`]?.version).toBe('1.0.0');
  });

  it('resolves afresh from a local tarball, which carries no registry flag', async () => {
    const lock = await installInto('from-tarball', appTarball);
    expect(lock.packages['node_modules/@fixture/app']).not.toHaveProperty('hasShrinkwrap');
    expect(lock.packages['node_modules/fixture-leaf']?.version).toBe('1.1.0');
  });
});
