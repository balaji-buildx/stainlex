import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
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

/** The pinned packages the bundle would list. */
const specifiers = ['typescript@5.9.3', '@types/jest@29.5.14'];

/** A child-process runner that records each request and answers with a fixed exit code. */
class RecordingRunner implements Pick<ChildProcessService, 'run'> {
  readonly requests: IChildProcessRequest[] = [];

  constructor(private readonly exitCode: number) {}

  run(request: IChildProcessRequest): Promise<IChildProcessOutcome> {
    this.requests.push(request);
    return Promise.resolve({
      exitCode: this.exitCode,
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
 * M6 task 596, the coordinator's ruling on F40 acceptance 2: when a runner names no check toolchain,
 * the action installs the bundle's pinned list into `<RUNNER_TEMP>/stainlex-toolchain`, reusing a
 * directory that already holds every package at its version, and names it for the checks.
 */
describe('CheckToolchainInstallService', () => {
  let root = '';
  let specifierFile = '';
  let runnerTemp = '';

  /** Installs one package's manifest at a version in the runner's toolchain directory. */
  function installManifest(name: string, version: string): void {
    const directory = join(runnerTemp, 'stainlex-toolchain', 'node_modules', name);
    mkdirSync(directory, { recursive: true });
    writeFileSync(join(directory, 'package.json'), JSON.stringify({ name, version }));
  }

  beforeEach(() => {
    root = mkdtempSync(join(tmpdir(), 'stainlex-toolchain-install-'));
    specifierFile = join(root, 'check-toolchain.json');
    writeFileSync(specifierFile, JSON.stringify(specifiers));
    runnerTemp = join(root, 'runner-temp');
    vi.stubEnv(toolchainModulesVariable, '');
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    rmSync(root, { recursive: true, force: true });
  });

  it('installs the pinned packages into the runner temp directory and names it', async () => {
    const runner = new RecordingRunner(0);
    const service = new CheckToolchainInstallService(
      new EnvService(),
      runner,
      toolchain,
      specifierFile,
    );

    const named = await service.ensureInstalled({ RUNNER_TEMP: runnerTemp });

    const modules = join(runnerTemp, 'stainlex-toolchain', 'node_modules');
    expect(named).toBe(modules);
    expect(runner.requests.map(({ command, args }) => [command, ...args])).toEqual([
      [
        '/toolchain/nodePackage',
        '/toolchain/npm',
        'install',
        '--no-audit',
        '--no-fund',
        '--prefix',
        join(runnerTemp, 'stainlex-toolchain'),
        ...specifiers,
      ],
    ]);
    expect(new EnvService().resolveProcessEnvironment()[toolchainModulesVariable]).toBe(modules);
  });

  it('reuses a directory that holds every package at its pinned version, without npm', async () => {
    installManifest('typescript', '5.9.3');
    installManifest('@types/jest', '29.5.14');
    const runner = new RecordingRunner(1);

    const named = await new CheckToolchainInstallService(
      new EnvService(),
      runner,
      toolchain,
      specifierFile,
    ).ensureInstalled({ RUNNER_TEMP: runnerTemp });

    expect(named).toBe(join(runnerTemp, 'stainlex-toolchain', 'node_modules'));
    expect(runner.requests).toEqual([]);
  });

  it('installs again when a package is at another version', async () => {
    installManifest('typescript', '5.9.2');
    installManifest('@types/jest', '29.5.14');
    const runner = new RecordingRunner(0);

    await new CheckToolchainInstallService(
      new EnvService(),
      runner,
      toolchain,
      specifierFile,
    ).ensureInstalled({ RUNNER_TEMP: runnerTemp });

    expect(runner.requests).toHaveLength(1);
  });

  it('leaves a named toolchain and a run from source alone', async () => {
    const runner = new RecordingRunner(1);
    const service = new CheckToolchainInstallService(
      new EnvService(),
      runner,
      toolchain,
      specifierFile,
    );
    const fromSource = new CheckToolchainInstallService(
      new EnvService(),
      runner,
      toolchain,
      join(root, 'no-such-list.json'),
    );

    expect(
      await service.ensureInstalled({ [toolchainModulesVariable]: '/installed/node_modules' }),
    ).toBeNull();
    expect(await fromSource.ensureInstalled({ RUNNER_TEMP: runnerTemp })).toBeNull();
    expect(runner.requests).toEqual([]);
  });

  it('fails with the typed exception, naming npm’s output, when npm cannot install', async () => {
    const service = new CheckToolchainInstallService(
      new EnvService(),
      new RecordingRunner(1),
      toolchain,
      specifierFile,
    );

    const install = service.ensureInstalled({ RUNNER_TEMP: runnerTemp });

    await expect(install).rejects.toThrow(CheckToolchainInstallFailedException);
    await expect(install).rejects.toThrow(/npm exited with code 1\nnpm error code ENOTCACHED/);
    expect(new EnvService().resolveProcessEnvironment()[toolchainModulesVariable]).toBe('');
  });
});
