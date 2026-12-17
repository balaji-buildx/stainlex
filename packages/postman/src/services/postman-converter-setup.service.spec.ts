import { createHash } from 'node:crypto';
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import {
  type IChildProcessOutcome,
  type IChildProcessRequest,
  type IProcessRunner,
  type IToolchain,
  ToolchainKind,
} from '@stainlex/writer-kit';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import {
  npmCiArguments,
  pinnedConverterDirectory,
  postmanConverterMarkerName,
} from '../constants/postman-converter-setup.constant.js';
import { PostmanConverterSetupFailedException } from '../exceptions/postman-converter-setup-failed.exception.js';
import type { IPostmanConverterSetupEnvironment } from '../interfaces/i-postman-converter-setup-environment.js';
import { PostmanConverterSetupService } from './postman-converter-setup.service.js';

/** The lock's SHA-256: what a finished setup's marker holds. */
const lockKey = createHash('sha256')
  .update(readFileSync(join(pinnedConverterDirectory, 'package-lock.json')))
  .digest('hex');

/** The toolchain the specs resolve: a fake Node and npm script, never run. */
const fakeToolchain: IToolchain = {
  resolve: (kind) => (kind === ToolchainKind.nodePackage ? '/fake/node' : '/fake/npm-cli.js'),
};

/**
 * A process runner standing in for `npm ci`: it records each request, notes whether the target held a marker while
 * it ran, installs a converter `package.json` of the given version when it succeeds, and answers the given outcome.
 */
class RecordingNpmRunner implements IProcessRunner {
  readonly requests: IChildProcessRequest[] = [];

  readonly markersSeenDuringRun: boolean[] = [];

  /**
   * @param converterDirectory - the target, checked for a marker during the run.
   * @param exitCode - the exit code to answer.
   * @param stderr - the stderr to answer.
   * @param installedVersion - the converter version written into `node_modules` on success.
   */
  constructor(
    private readonly converterDirectory: string,
    private readonly exitCode = 0,
    private readonly stderr = '',
    private readonly installedVersion = '6.4.6',
  ) {}

  /**
   * Records the request and answers the outcome.
   *
   * @param request - the `npm ci` request.
   * @returns the outcome, as core's `ChildProcessService` would give it.
   */
  run(request: IChildProcessRequest): Promise<IChildProcessOutcome> {
    this.requests.push(request);
    this.markersSeenDuringRun.push(
      existsSync(join(this.converterDirectory, postmanConverterMarkerName)),
    );
    if (this.exitCode === 0) {
      const packageDirectory = join(request.cwd, 'node_modules', 'openapi-to-postmanv2');
      mkdirSync(packageDirectory, { recursive: true });
      writeFileSync(
        join(packageDirectory, 'package.json'),
        JSON.stringify({ name: 'openapi-to-postmanv2', version: this.installedVersion }),
      );
    }
    return Promise.resolve({
      exitCode: this.exitCode,
      signal: null,
      timedOut: false,
      spawnError: null,
      stdout: '',
      stderr: this.stderr,
      output: this.stderr,
      outputHead: this.stderr,
      outputChars: this.stderr.length,
      isOutputCut: false,
    });
  }
}

describe('PostmanConverterSetupService (F49, task 1418)', () => {
  let cacheDirectory: string;
  let converterDirectory: string;
  const announced: string[] = [];
  const listener = { onFetch: (url: string): void => void announced.push(url) };

  /** The service over the given runner, writing to the temporary cache. */
  const createService = (
    runner: IProcessRunner,
    npmRegistry: string | null = null,
  ): PostmanConverterSetupService => {
    const environment: IPostmanConverterSetupEnvironment = { converterDirectory, npmRegistry };
    return new PostmanConverterSetupService(runner, fakeToolchain, environment);
  };

  beforeEach(() => {
    cacheDirectory = mkdtempSync(join(tmpdir(), 'stainlex-postman-setup-spec-'));
    converterDirectory = join(cacheDirectory, 'postman-converter', '6.4.6');
    announced.length = 0;
  });

  afterEach(() => {
    rmSync(cacheDirectory, { recursive: true, force: true });
  });

  it('writes the marker last', async () => {
    const runner = new RecordingNpmRunner(converterDirectory);
    const outcome = await createService(runner).setUp(listener);

    expect(outcome).toEqual({
      converterDirectory,
      registryUrl: 'https://registry.npmjs.org/',
      isAlreadySetUp: false,
    });
    expect(runner.markersSeenDuringRun).toEqual([false]);
    expect(runner.requests[0]?.cwd).not.toBe(converterDirectory);
    expect(runner.requests[0]?.command).toBe('/fake/node');
    expect(runner.requests[0]?.args).toEqual(['/fake/npm-cli.js', ...npmCiArguments]);
    const markerPath = join(converterDirectory, postmanConverterMarkerName);
    expect(readFileSync(markerPath, 'utf8')).toBe(lockKey);
    const installed = [
      'package.json',
      'package-lock.json',
      'node_modules/openapi-to-postmanv2/package.json',
    ];
    for (const file of installed) {
      expect(statSync(join(converterDirectory, file)).mtimeMs).toBeLessThanOrEqual(
        statSync(markerPath).mtimeMs,
      );
    }
    expect(readFileSync(join(converterDirectory, 'package-lock.json'))).toEqual(
      readFileSync(join(pinnedConverterDirectory, 'package-lock.json')),
    );
  });

  it('leaves no trusted cache when npm ci fails', async () => {
    const stderr = 'npm error code EINTEGRITY\nnpm error sha512 integrity checksum failed';
    const runner = new RecordingNpmRunner(converterDirectory, 1, stderr);

    const setUp = createService(runner).setUp(listener);

    await expect(setUp).rejects.toThrow(PostmanConverterSetupFailedException);
    await expect(setUp).rejects.toThrow('npm ci exited with 1: npm error code EINTEGRITY');
    expect(existsSync(converterDirectory)).toBe(false);
    expect(readdirSync(join(cacheDirectory, 'postman-converter'))).toEqual([]);
  });

  it('runs nothing when the marker matches', async () => {
    await createService(new RecordingNpmRunner(converterDirectory)).setUp(listener);
    announced.length = 0;
    const runner = new RecordingNpmRunner(converterDirectory);

    const outcome = await createService(runner).setUp(listener);

    expect(outcome).toEqual({ converterDirectory, registryUrl: null, isAlreadySetUp: true });
    expect(runner.requests).toEqual([]);
    expect(announced).toEqual([]);
  });

  it('passes NPM_CONFIG_REGISTRY to npm', async () => {
    const mirror = 'http://127.0.0.1:4873/';
    const runner = new RecordingNpmRunner(converterDirectory);
    await createService(runner, mirror).setUp(listener);
    expect(runner.requests[0]?.environment).toEqual({ NPM_CONFIG_REGISTRY: mirror });
    expect(announced).toEqual([mirror]);

    rmSync(converterDirectory, { recursive: true });
    const unset = new RecordingNpmRunner(converterDirectory);
    await createService(unset).setUp(listener);
    expect(unset.requests[0]?.environment).toEqual({});
  });

  it('refuses an installed version that is not the pin', async () => {
    const runner = new RecordingNpmRunner(converterDirectory, 0, '', '6.4.5');

    await expect(createService(runner).setUp(listener)).rejects.toThrow(
      'npm ci installed version 6.4.5 of openapi-to-postmanv2, not the pinned 6.4.6.',
    );
    expect(existsSync(join(converterDirectory, postmanConverterMarkerName))).toBe(false);
  });

  it('never prints a token from the registry URL', async () => {
    const registry = 'https://user:s3cret@mirror.example/npm/?token=t0ken';
    const stderr = `npm error 404 Not Found - GET ${registry}openapi-to-postmanv2/-/x.tgz?token=t0ken`;
    const runner = new RecordingNpmRunner(converterDirectory, 1, stderr);

    const message = await createService(runner, registry)
      .setUp(listener)
      .then(
        () => 'resolved',
        (thrown: Error) => thrown.message,
      );

    expect(announced).toEqual(['https://mirror.example/npm/']);
    expect(runner.requests[0]?.environment).toEqual({ NPM_CONFIG_REGISTRY: registry });
    expect(message).toContain('https://mirror.example/npm/');
    expect(message).not.toMatch(/s3cret|t0ken|user:/u);
  });

  it('refuses a registry that is not a URL without echoing it, fetching nothing', async () => {
    const runner = new RecordingNpmRunner(converterDirectory);

    await expect(createService(runner, 'not a url t0ken').setUp(listener)).rejects.toThrow(
      'NPM_CONFIG_REGISTRY is not an http or https URL; nothing was fetched.',
    );
    expect([runner.requests, announced]).toEqual([[], []]);
  });

  it('refuses to replace a directory it did not set up, deleting nothing', async () => {
    mkdirSync(converterDirectory, { recursive: true });
    writeFileSync(join(converterDirectory, 'keep.txt'), "the user's file");
    const runner = new RecordingNpmRunner(converterDirectory);

    await expect(createService(runner).setUp(listener)).rejects.toThrow(converterDirectory);
    expect(readFileSync(join(converterDirectory, 'keep.txt'), 'utf8')).toBe("the user's file");
    expect(runner.requests).toEqual([]);
  });

  it('replaces an install whose marker names another lock', async () => {
    mkdirSync(join(converterDirectory, 'node_modules'), { recursive: true });
    writeFileSync(join(converterDirectory, postmanConverterMarkerName), 'stale');
    const runner = new RecordingNpmRunner(converterDirectory);

    const outcome = await createService(runner).setUp(listener);

    expect(outcome.isAlreadySetUp).toBe(false);
    expect(readFileSync(join(converterDirectory, postmanConverterMarkerName), 'utf8')).toBe(
      lockKey,
    );
  });
});
