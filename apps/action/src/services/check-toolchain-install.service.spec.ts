import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import {
  type ChildProcessService,
  EnvService,
  type IChildProcessOutcome,
  type IChildProcessRequest,
  toolchainModulesVariable,
} from '@stainlex/core';
import type { IToolchain } from '@stainlex/writer-kit';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { CheckToolchainInstallFailedException } from '../exceptions/check-toolchain-install-failed.exception.js';
import { CheckToolchainInstallService } from './check-toolchain-install.service.js';

/** The bundle's toolchain lockfile, as text. */
const lockfileText =
  '{"lockfileVersion":3,"packages":{"node_modules/typescript":{"version":"5.9.3"}}}\n';

/**
 * A child-process runner standing in for npm: each call takes the next exit code and writes a
 * `node_modules` into the `--prefix` directory, as `npm ci` does, and as a killed one leaves it.
 */
class ScriptedNpm implements Pick<ChildProcessService, 'run'> {
  readonly requests: IChildProcessRequest[] = [];

  constructor(private readonly exitCodes: number[]) {}

  run(request: IChildProcessRequest): Promise<IChildProcessOutcome> {
    this.requests.push(request);
    const exitCode = this.exitCodes.shift() ?? 0;
    const prefix = request.args[request.args.indexOf('--prefix') + 1] ?? '';
    // A failing npm leaves top-level packages behind too, as a killed one does.
    mkdirSync(join(prefix, 'node_modules', 'typescript'), { recursive: true });
    return Promise.resolve({
      exitCode,
      signal: null,
      timedOut: false,
      spawnError: null,
      stdout: '',
      stderr: 'npm error code ENOTCACHED',
      output: 'npm error code ENOTCACHED',
      outputHead: '',
      outputChars: 25,
      isOutputCut: false,
    });
  }
}

/** Node and npm, by fixed names, so a request can be read. */
const toolchain: IToolchain = { resolve: (kind) => `/toolchain/${kind}` };

/**
 * M6 task 596, fix rounds 1 and 2: when a runner names no check toolchain, the action installs the
 * bundle's toolchain project with `npm ci --ignore-scripts` into `<RUNNER_TEMP>/stainlex-toolchain`,
 * atomically (a partial sibling renamed into place only on success), reusing a directory only when its
 * lockfile is the bundle's, and names it for the checks.
 */
describe('CheckToolchainInstallService', () => {
  let root = '';
  let project = '';
  let runnerTemp = '';
  let directory = '';

  /** The service over a scripted npm. */
  function createService(npm: ScriptedNpm): CheckToolchainInstallService {
    return new CheckToolchainInstallService(new EnvService(), npm, toolchain, project);
  }

  /** Lays out an installed toolchain directory with this lockfile text. */
  function writeInstalled(lockfile: string): void {
    mkdirSync(join(directory, 'node_modules', 'typescript'), { recursive: true });
    writeFileSync(join(directory, 'package-lock.json'), lockfile);
  }

  beforeEach(() => {
    root = mkdtempSync(join(tmpdir(), 'stainlex-toolchain-install-'));
    project = join(root, 'check-toolchain');
    mkdirSync(project);
    writeFileSync(join(project, 'package.json'), '{"name":"stainlex-check-toolchain"}\n');
    writeFileSync(join(project, 'package-lock.json'), lockfileText);
    runnerTemp = join(root, 'runner-temp');
    directory = join(runnerTemp, 'stainlex-toolchain');
    vi.stubEnv(toolchainModulesVariable, '');
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    rmSync(root, { recursive: true, force: true });
  });

  it('runs npm ci --ignore-scripts in a partial directory, then moves it into place and names it', async () => {
    const npm = new ScriptedNpm([0]);

    const named = await createService(npm).ensureInstalled({ RUNNER_TEMP: runnerTemp });

    const partial = `${directory}.partial-${String(process.pid)}`;
    expect(npm.requests.map(({ command, args, cwd }) => [command, cwd, ...args])).toEqual([
      [
        '/toolchain/nodePackage',
        partial,
        '/toolchain/npm',
        'ci',
        '--ignore-scripts',
        '--no-audit',
        '--no-fund',
        '--prefix',
        partial,
      ],
    ]);
    expect(named).toBe(join(directory, 'node_modules'));
    expect(existsSync(partial)).toBe(false);
    expect(readFileSync(join(directory, 'package-lock.json'), 'utf8')).toBe(lockfileText);
    expect(new EnvService().resolveProcessEnvironment()[toolchainModulesVariable]).toBe(named);
  });

  it('reuses a directory whose lockfile is the bundle’s, without npm', async () => {
    writeInstalled(lockfileText);
    const npm = new ScriptedNpm([1]);

    expect(await createService(npm).ensureInstalled({ RUNNER_TEMP: runnerTemp })).toBe(
      join(directory, 'node_modules'),
    );
    expect(npm.requests).toEqual([]);
  });

  it.each([
    ['an older lockfile', '{"lockfileVersion":3,"packages":{}}\n'],
    ['a truncated lockfile', lockfileText.slice(0, 20)],
  ])('removes and installs again a directory with %s', async (_case, lockfile) => {
    writeInstalled(lockfile);
    writeFileSync(join(directory, 'stale-file'), '');
    const npm = new ScriptedNpm([0]);

    await createService(npm).ensureInstalled({ RUNNER_TEMP: runnerTemp });

    expect(npm.requests).toHaveLength(1);
    expect(existsSync(join(directory, 'stale-file'))).toBe(false);
    expect(readFileSync(join(directory, 'package-lock.json'), 'utf8')).toBe(lockfileText);
  });

  it('installs again when a directory has no node_modules or no lockfile', async () => {
    mkdirSync(directory, { recursive: true });
    writeFileSync(join(directory, 'package-lock.json'), lockfileText);
    const npm = new ScriptedNpm([0]);

    await createService(npm).ensureInstalled({ RUNNER_TEMP: runnerTemp });

    expect(npm.requests).toHaveLength(1);
  });

  it('fails with the typed exception and leaves nothing to reuse, then installs on the next run', async () => {
    const npm = new ScriptedNpm([1, 0]);
    const service = createService(npm);

    const failed = service.ensureInstalled({ RUNNER_TEMP: runnerTemp });

    await expect(failed).rejects.toThrow(CheckToolchainInstallFailedException);
    await expect(failed).rejects.toThrow(
      /npm ci --ignore-scripts exited with code 1\nnpm error code ENOTCACHED/,
    );
    expect(existsSync(directory)).toBe(false);
    expect(existsSync(`${directory}.partial-${String(process.pid)}`)).toBe(false);
    expect(new EnvService().resolveProcessEnvironment()[toolchainModulesVariable]).toBe('');

    expect(await service.ensureInstalled({ RUNNER_TEMP: runnerTemp })).toBe(
      join(directory, 'node_modules'),
    );
    expect(npm.requests).toHaveLength(2);
  });

  it('leaves a named toolchain and a run from source alone', async () => {
    const npm = new ScriptedNpm([1]);
    const fromSource = new CheckToolchainInstallService(
      new EnvService(),
      npm,
      toolchain,
      join(root, 'no-such-project'),
    );

    expect(
      await createService(npm).ensureInstalled({
        [toolchainModulesVariable]: '/installed/node_modules',
      }),
    ).toBeNull();
    expect(await fromSource.ensureInstalled({ RUNNER_TEMP: runnerTemp })).toBeNull();
    expect(npm.requests).toEqual([]);
  });
});
