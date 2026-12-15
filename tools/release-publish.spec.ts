import { execFile, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { EnvService } from '@stainlex/core';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { publishNpmVersion } from '../packages/release/src/constants/npm-publish.constant.ts';
import { startFakeNpmRegistry } from '../test/support/fake-npm-registry.mts';
import type { IFakeNpmRegistry } from '../test/support/interfaces/i-registry-fakes.ts';
import type {
  IPublishRunOptions,
  IPublishRunResult,
  IRecordedUserConfig,
} from './interfaces/release-publish.interface.ts';

const repositoryRoot = fileURLToPath(new URL('..', import.meta.url));
const scriptPath = join(repositoryRoot, 'tools/release/publish-cli-npm.sh');
const releaseText = readFileSync(join(repositoryRoot, '.github/workflows/release.yml'), 'utf8');

const packageName = '@stainlex/cli';
const packageVersion = '0.1.0';
const tarballName = `stainlex-cli-${packageVersion}.tgz`;

/** A token-shaped value no real registry ever issued, so a leak of it is easy to spot. */
const plantedToken = 'npm_plantedTokenForTheSpecOnly0123456789';

/** A registry nothing listens on: port 9 (discard) is never served on a test machine. */
const unreachableRegistry = 'http://127.0.0.1:9/';

/** The line the script stops with when the first publish has to be done with the runbook's token. */
const firstPublishMessage = 'first publish: see the R8 runbook, task 1174';

/**
 * The fake `npm` put first on `PATH`. `--version` answers the pinned npm version; `publish` records
 * its arguments and the user config it would authenticate with, then succeeds without any network;
 * every other command (`view`) goes to the real npm, which asks the fake registry. Real `--provenance`
 * refuses to run off a cloud CI runner, which is why `publish` is faked.
 */
const fakeNpmScript = `#!/usr/bin/env bash
set -euo pipefail
case "$1" in
  --version)
    echo '${publishNpmVersion}'
    ;;
  publish)
    printf '%s\\n' "$@" > "$FAKE_NPM_RECORD/arguments"
    printf '%s' "$NPM_CONFIG_USERCONFIG" > "$FAKE_NPM_RECORD/userconfig-path"
    cat "$NPM_CONFIG_USERCONFIG" > "$FAKE_NPM_RECORD/userconfig-text"
    ;;
  *)
    exec "$REAL_NPM" "$@"
    ;;
esac
`;

/** The real npm, found the way bash finds it, before the fake goes first on `PATH`. */
const realNpm = spawnSync('bash', ['-c', 'command -v npm'], { encoding: 'utf8' }).stdout.trim();

/**
 * Reads a file the fake `npm` wrote, if it did.
 *
 * @param path - the file.
 * @returns its text, or `undefined` when the fake never wrote it.
 */
function readRecord(path: string): string | undefined {
  return existsSync(path) ? readFileSync(path, 'utf8') : undefined;
}

describe('the npm publish script', () => {
  let workDirectory: string;
  let registry: IFakeNpmRegistry;

  beforeEach(async () => {
    workDirectory = mkdtempSync(join(tmpdir(), 'stainlex-release-publish-'));
    for (const folder of ['bin', 'record', 'runner-temp', 'cache', 'package']) {
      mkdirSync(join(workDirectory, folder));
    }
    writeFileSync(join(workDirectory, 'bin/npm'), fakeNpmScript, { mode: 0o755 });
    writeFileSync(join(workDirectory, 'userconfig'), '');
    writeFileSync(
      join(workDirectory, 'package/package.json'),
      JSON.stringify({ name: packageName, version: packageVersion }),
    );
    const packed = spawnSync('tar', ['-czf', tarballName, 'package'], { cwd: workDirectory });
    expect(packed.status).toBe(0);
    registry = await startFakeNpmRegistry();
  });

  afterEach(async () => {
    await registry.stop();
    rmSync(workDirectory, { recursive: true, force: true });
  });

  /**
   * Publishes versions of the package to the fake registry, as an earlier release would have.
   *
   * @param versions - the versions the registry should hold.
   */
  async function seedRegistry(versions: readonly string[]): Promise<void> {
    const response = await fetch(`${registry.origin}/${encodeURIComponent(packageName)}`, {
      method: 'PUT',
      body: JSON.stringify({
        name: packageName,
        versions: Object.fromEntries(
          versions.map((version) => [version, { name: packageName, version }]),
        ),
        'dist-tags': { latest: versions.at(-1) },
      }),
    });
    expect(response.status).toBe(200);
  }

  /**
   * Runs the publish script with bash, its `npm` the fake and its registry the fake registry.
   *
   * @param options - the token, dry run and tracing for this run.
   * @returns what the script printed and what the fake `npm publish` was asked to do.
   */
  async function runPublish(options: IPublishRunOptions): Promise<IPublishRunResult> {
    const record = join(workDirectory, 'record');
    const scriptArguments = [join(workDirectory, tarballName)];
    if (options.dryRun === true) scriptArguments.push('--dry-run');
    let status: number | null = null;
    const tracing = options.traced === true ? '-x' : '+x';
    // bash puts the fake first on its own PATH, so the path is converted the way bash spells it.
    const launcher = `PATH="$(cd "$FAKE_NPM_BIN" && pwd):$PATH" exec bash ${tracing} "$@"`;
    const variables: Record<string, string> = {
      FAKE_NPM_BIN: join(workDirectory, 'bin'),
      REAL_NPM: realNpm,
      FAKE_NPM_RECORD: record,
      RUNNER_TEMP: join(workDirectory, 'runner-temp'),
      NPM_CONFIG_USERCONFIG: join(workDirectory, 'userconfig'),
      NPM_CONFIG_REGISTRY: options.registry ?? `${registry.origin}/`,
      NPM_CONFIG_CACHE: join(workDirectory, 'cache'),
      NPM_CONFIG_FETCH_RETRIES: '0',
    };
    if (options.token !== undefined) variables.NPM_TOKEN = options.token;
    // Isolated: no npm setting or token of the machine (or of the pnpm running vitest) reaches the run.
    const environment = new EnvService().resolveIsolatedEnvironment(variables);
    // Run without blocking: the fake registry answers from this same process.
    const output = await new Promise<string>((resolve) => {
      execFile(
        'bash',
        ['-c', launcher, 'bash', scriptPath, ...scriptArguments],
        { encoding: 'utf8', env: environment },
        (error, stdout, stderr) => {
          if (error === null) status = 0;
          else if (typeof error.code === 'number') status = error.code;
          resolve(`${stdout}${stderr}`);
        },
      );
    });
    const argumentsText = readRecord(join(record, 'arguments'));
    const userConfigPath = readRecord(join(record, 'userconfig-path'));
    const userConfig: IRecordedUserConfig | undefined =
      userConfigPath === undefined
        ? undefined
        : { path: userConfigPath, text: readRecord(join(record, 'userconfig-text')) ?? '' };
    return {
      status,
      output,
      publishArguments: argumentsText?.trimEnd().split('\n'),
      publishUserConfig: userConfig,
    };
  }

  it('publishes the given tarball with provenance and public access', async () => {
    await seedRegistry(['0.0.9']);
    const run = await runPublish({});
    expect(run.status, run.output).toBe(0);
    expect(run.publishArguments).toEqual([
      'publish',
      join(workDirectory, tarballName),
      '--provenance',
      '--access',
      'public',
    ]);
  });

  it('skips a version already on the registry', async () => {
    await seedRegistry([packageVersion]);
    const run = await runPublish({ token: plantedToken });
    expect(run.status, run.output).toBe(0);
    expect(run.output).toContain(`${packageName}@${packageVersion} is already on the registry`);
    expect(run.publishArguments).toBeUndefined();
  });

  it('stops at the first-publish step when the package does not exist and no token is set', async () => {
    const run = await runPublish({});
    expect(run.status).not.toBe(0);
    expect(run.output).toContain(firstPublishMessage);
    expect(run.publishArguments).toBeUndefined();
  });

  it('stops, publishing nothing, when the registry cannot be asked', async () => {
    const run = await runPublish({ token: plantedToken, registry: unreachableRegistry });
    expect(run.status).not.toBe(0);
    expect(run.output).toContain(`npm view ${packageName} name failed`);
    expect(run.publishArguments).toBeUndefined();
  });

  it('passes --dry-run and publishes nothing in a dry run', async () => {
    const run = await runPublish({ token: plantedToken, dryRun: true });
    expect(run.status, run.output).toBe(0);
    expect(run.publishArguments).toContain('--dry-run');
    expect(run.publishUserConfig?.path).toBe(join(workDirectory, 'userconfig'));
    expect(registry.requests.filter((request) => request.method === 'PUT')).toEqual([]);
  });

  it('never prints the token', async () => {
    await seedRegistry(['0.0.9']);
    const run = await runPublish({ token: plantedToken, traced: true });
    expect(run.status, run.output).toBe(0);
    expect(run.output).not.toContain(plantedToken);
    const userConfig = run.publishUserConfig;
    // The literal reference `${NPM_TOKEN}`, which npm expands when it reads the file; never the token.
    expect(userConfig?.text).toMatch(/^\/\/registry\.npmjs\.org\/:_authToken=\$\{NPM_TOKEN\}\n$/u);
    expect(userConfig?.path.startsWith(join(workDirectory, 'runner-temp'))).toBe(true);
    expect(existsSync(userConfig?.path ?? '')).toBe(false);
  });

  it('publishes with the npm version F39 pins, installed by the npm job', () => {
    const script = readFileSync(scriptPath, 'utf8');
    expect(script).toContain(`required_npm_version='${publishNpmVersion}'`);
    expect(releaseText).toContain(`npm install --global npm@${publishNpmVersion}`);
  });
});
