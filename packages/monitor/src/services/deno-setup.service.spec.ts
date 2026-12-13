import { createHash } from 'node:crypto';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import {
  ScriptedAction,
  type IScriptedResponse,
  type IScriptedServerHandle,
} from '@stainlex/conformance';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { denoPins } from '../constants/deno-pins.constant.js';
import {
  denoCacheArguments,
  denoCacheLayout,
  denoSetupMarkerName,
} from '../constants/deno-setup.constant.js';
import type { IDenoPins } from '../interfaces/i-deno-pins.js';
import type { IDenoSetupRequest } from '../interfaces/i-deno-setup-request.js';
import { FakeClock } from '../test-support/fake-time.spec-support.js';
import { LoopbackOnlyHttpRequester } from '../test-support/loopback-only.spec-support.js';
import { createScriptedServer } from '../test-support/scripted-server.spec-support.js';
import { DenoSetupService } from './deno-setup.service.js';
import { buildAsciiDenoZip, RecordingDenoCacheRunner } from './deno-setup.spec-support.js';
import { NodeHttpRequester } from './node.http-requester.js';

/** The pinned linux-x64 asset, which every case but the platform refusal downloads. */
const linuxAsset = 'deno-x86_64-unknown-linux-gnu.zip';

/** A registry no request reaches: `deno cache` is the fake runner. */
const fakeRegistry = 'http://127.0.0.1:4873/';

/** The checksum error Deno prints when a tarball differs from its locked integrity (spike 1110). */
const checksumStderr =
  'error: Tarball checksum did not match what was provided by npm registry for chai@4.3.8.';

describe('DenoSetupService (R2, task 1114)', () => {
  const scriptedServer = createScriptedServer();
  const zip = buildAsciiDenoZip('deno');
  const zipSha256 = createHash('sha256').update(zip).digest('hex');
  const pins: IDenoPins = {
    ...denoPins,
    platforms: denoPins.platforms.map((platform) => ({ ...platform, sha256: zipSha256 })),
  };
  const zipResponse: IScriptedResponse = {
    action: ScriptedAction.respond,
    status: 200,
    headers: { 'content-type': 'application/zip' },
    rawBody: zip.toString('ascii'),
  };
  let handle: IScriptedServerHandle;
  let cacheDirectory: string;

  /** The service over a loopback-only requester and the given `deno cache` stand-in. */
  const createService = (
    runner: RecordingDenoCacheRunner,
    servicePins: IDenoPins = pins,
  ): DenoSetupService =>
    new DenoSetupService(
      new LoopbackOnlyHttpRequester(new NodeHttpRequester(new FakeClock())),
      runner,
      servicePins,
    );

  /** A linux-x64 request against the scripted release server. */
  const createRequest = (overrides: Partial<IDenoSetupRequest> = {}): IDenoSetupRequest => ({
    platform: 'linux',
    arch: 'x64',
    cacheDirectory,
    releaseUrl: `${handle.origin}/v2.9.8`,
    npmRegistry: fakeRegistry,
    isBinaryOnly: false,
    ...overrides,
  });

  /** Where setup puts the linux-x64 binary. */
  const binaryDirectory = (): string =>
    join(cacheDirectory, denoCacheLayout.toolDirectory, denoPins.version, 'linux-x64');

  const signal = new AbortController().signal;
  const silent = { onFetch: (): void => undefined };

  beforeEach(async () => {
    cacheDirectory = mkdtempSync(join(tmpdir(), 'stainlex-deno-setup-spec-'));
    handle = await scriptedServer.start([
      {
        method: 'GET',
        path: `/v2.9.8/${linuxAsset}`,
        // Two answers: the cases that set up twice, or in two caches, download twice.
        responses: [zipResponse, zipResponse],
      },
    ]);
  });

  afterEach(async () => {
    await handle.stop();
    rmSync(cacheDirectory, { recursive: true, force: true });
  });

  it('refuses a download whose sha256 differs and writes no marker', async () => {
    const runner = new RecordingDenoCacheRunner();
    const tampered: IDenoPins = {
      ...pins,
      platforms: pins.platforms.map((platform) => ({ ...platform, sha256: '0'.repeat(64) })),
    };
    const outcome = await createService(runner, tampered).setUp(createRequest(), silent, signal);
    expect(outcome.diagnostics.map(({ code }) => code)).toEqual(['Monitor/DenoDownloadMismatch']);
    expect(outcome.diagnostics[0]?.message).toContain(zipSha256);
    expect(existsSync(join(cacheDirectory, denoCacheLayout.toolDirectory))).toBe(false);
    expect(existsSync(join(cacheDirectory, denoCacheLayout.denoDirectory))).toBe(false);
    expect(runner.requests).toHaveLength(0);
  });

  it('fetches nothing when Deno is already set up', async () => {
    const runner = new RecordingDenoCacheRunner();
    const first = await createService(runner).setUp(createRequest(), silent, signal);
    expect(first.diagnostics).toEqual([]);
    const second = await createService(runner).setUp(createRequest(), silent, signal);
    expect(second).toEqual({ ...first, fetchedUrls: [], isAlreadySetUp: true });
    expect(handle.listRecordedRequests()).toHaveLength(1);
    expect(runner.requests).toHaveLength(1);
  });

  it('refuses linux-arm64 with DenoPlatformUnsupported', async () => {
    const runner = new RecordingDenoCacheRunner();
    const outcome = await createService(runner, denoPins).setUp(
      createRequest({ arch: 'arm64' }),
      silent,
      signal,
    );
    expect(outcome.diagnostics.map(({ code }) => code)).toEqual([
      'Monitor/DenoPlatformUnsupported',
    ]);
    expect(outcome.diagnostics[0]?.message).toContain('linux-arm64');
    expect(outcome.fetchedUrls).toEqual([]);
    expect(handle.listRecordedRequests()).toHaveLength(0);
  });

  it('runs deno cache against the frozen pinned lock', async () => {
    const runner = new RecordingDenoCacheRunner();
    const outcome = await createService(runner).setUp(createRequest(), silent, signal);
    const denoPath = join(binaryDirectory(), 'deno');
    const denoDirectory = join(cacheDirectory, denoCacheLayout.denoDirectory);
    expect(outcome).toMatchObject({ denoPath, denoDirectory, isAlreadySetUp: false });
    expect(readFileSync(denoPath, 'utf8')).toMatch(/^fake deno executable/u);
    expect(runner.requests).toHaveLength(1);
    expect(runner.requests[0]?.command).toBe(denoPath);
    expect(runner.requests[0]?.args).toEqual(denoCacheArguments);
    expect(runner.requests[0]?.args).toContain('--frozen');
    expect(runner.locks).toEqual([denoPins.lock]);
    expect(readFileSync(join(denoDirectory, 'cached.txt'), 'utf8')).toBe('cached');
    expect(readFileSync(join(binaryDirectory(), denoSetupMarkerName), 'utf8')).toMatch(
      /^[0-9a-f]{64}$/u,
    );
    expect(existsSync(join(denoDirectory, denoSetupMarkerName))).toBe(true);
  });

  it('raises DenoLibraryMismatch when any locked integrity differs', async () => {
    const runner = new RecordingDenoCacheRunner(1, checksumStderr);
    const outcome = await createService(runner).setUp(createRequest(), silent, signal);
    expect(outcome.diagnostics.map(({ code }) => code)).toEqual(['Monitor/DenoLibraryMismatch']);
    expect(outcome.diagnostics[0]?.message).toContain('Tarball checksum did not match');
    expect(existsSync(join(cacheDirectory, denoCacheLayout.denoDirectory))).toBe(false);
    expect(existsSync(join(binaryDirectory(), denoSetupMarkerName))).toBe(false);
  });

  it('maps any other frozen refusal to DenoLibraryMismatch and any other exit to DenoSetupFailed', async () => {
    const outdated = new RecordingDenoCacheRunner(1, 'error: The lockfile is out of date.');
    const crashed = new RecordingDenoCacheRunner(2, 'error: something else');
    const [refused, failed] = await Promise.all([
      createService(outdated).setUp(createRequest(), silent, signal),
      createService(crashed).setUp(
        createRequest({ cacheDirectory: mkdtempSync(join(cacheDirectory, 'other-')) }),
        silent,
        signal,
      ),
    ]);
    expect(refused.diagnostics.map(({ code }) => code)).toEqual(['Monitor/DenoLibraryMismatch']);
    expect(failed.diagnostics.map(({ code }) => code)).toEqual(['Monitor/DenoSetupFailed']);
    expect(failed.diagnostics[0]?.message).toContain('error: something else');
  });

  it('passes NPM_CONFIG_REGISTRY and DENO_NO_UPDATE_CHECK to deno cache', async () => {
    const runner = new RecordingDenoCacheRunner();
    await createService(runner).setUp(createRequest(), silent, signal);
    expect(runner.requests[0]?.environment).toMatchObject({
      NPM_CONFIG_REGISTRY: fakeRegistry,
      DENO_NO_UPDATE_CHECK: '1',
    });
    const defaulted = new RecordingDenoCacheRunner();
    await createService(defaulted).setUp(
      createRequest({ npmRegistry: null, cacheDirectory: mkdtempSync(join(cacheDirectory, 'x-')) }),
      silent,
      signal,
    );
    expect(defaulted.requests[0]?.environment.NPM_CONFIG_REGISTRY).toBe(
      'https://registry.npmjs.org/',
    );
  });

  it('lists every URL before fetching it', async () => {
    const runner = new RecordingDenoCacheRunner();
    const heard: string[] = [];
    const sentBefore: number[] = [];
    const listener = {
      onFetch: (url: string): void => {
        heard.push(url);
        sentBefore.push(handle.listRecordedRequests().length + runner.requests.length);
      },
    };
    const outcome = await createService(runner).setUp(createRequest(), listener, signal);
    expect(heard[0]).toBe(`${handle.origin}/v2.9.8/${linuxAsset}`);
    expect(heard).toContain(`${fakeRegistry}chai`);
    expect(heard).toContain(`${fakeRegistry}loupe/-/loupe-2.3.7.tgz`);
    expect(heard).toHaveLength(1 + 4 + 11);
    expect(outcome.fetchedUrls).toEqual(heard);
    // The zip is announced before its GET, and every registry URL before `deno cache` starts.
    expect(sentBefore).toEqual([0, ...Array<number>(15).fill(1)]);
    expect(handle.listRecordedRequests().map(({ path }) => path)).toEqual([
      `/v2.9.8/${linuxAsset}`,
    ]);
  });

  it('sets up only the binary for a binary-only request', async () => {
    const runner = new RecordingDenoCacheRunner();
    const outcome = await createService(runner).setUp(
      createRequest({ isBinaryOnly: true }),
      silent,
      signal,
    );
    expect(outcome.diagnostics).toEqual([]);
    expect(outcome.denoDirectory).toBeNull();
    expect(outcome.fetchedUrls).toHaveLength(1);
    expect(runner.requests).toHaveLength(0);
    expect(existsSync(join(binaryDirectory(), denoSetupMarkerName))).toBe(true);
  });

  it('refuses a redirect outside the allowed hosts as DenoSetupFailed', async () => {
    await handle.stop();
    handle = await scriptedServer.start([
      {
        method: 'GET',
        path: `/v2.9.8/${linuxAsset}`,
        responses: [
          {
            action: ScriptedAction.respond,
            status: 302,
            headers: { location: 'http://127.0.0.1:9/elsewhere.zip' },
          },
        ],
      },
    ]);
    const outcome = await createService(new RecordingDenoCacheRunner()).setUp(
      createRequest(),
      silent,
      signal,
    );
    expect(outcome.diagnostics.map(({ code }) => code)).toEqual(['Monitor/DenoSetupFailed']);
    expect(outcome.diagnostics[0]?.message).toContain('refused');
    expect(existsSync(join(cacheDirectory, denoCacheLayout.toolDirectory))).toBe(false);
  });
});
