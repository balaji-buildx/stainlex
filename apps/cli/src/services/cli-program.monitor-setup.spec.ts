import { mkdtempSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { createStainlexCore, type IStainlexCore } from '@stainlex/core';
import {
  denoPins,
  type IDenoSetupListener,
  type IDenoSetupOutcome,
  type IDenoSetupRequest,
  NodeHttpRequester,
} from '@stainlex/monitor';
import {
  createScriptedServer,
  FakeClock,
  type IScriptedServerHandle,
  LoopbackOnlyHttpRequester,
  ScriptedAction,
} from '@stainlex/monitor/test-support';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { ExitCode } from '../enums/exit-code.enum.js';
import { CliProgramService } from './cli-program.service.js';
import {
  CapturingReporter,
  FakeHostProcess,
  uncalledWorkspaceWatchAndConformanceMethods,
} from './cli-program.spec-support.js';
import { ExitCodeService } from './exit-code.service.js';

/** One `stainlex monitor setup` command line: its exit code and what it printed. */
interface ISetupCliRun {
  exitCode: ExitCode;
  stdout: string;
  stderr: string;
}

const releaseUrl = 'https://example.invalid/deno';
const zipUrl = `${releaseUrl}/deno-x86_64-unknown-linux-gnu.zip`;
/** A signed redirect's query, which must never reach a JSON document. */
const signedQuery = 'X-Amz-Signature=SECRET_SIGNATURE';
const registryUrl = 'https://example.invalid/registry/pkg.tgz';

/** A setup that downloaded the zip, then one package, and wrote both caches. */
const setUpOutcome: IDenoSetupOutcome = {
  fetchedUrls: [zipUrl, registryUrl],
  denoPath: '/cache/deno/2.9.8/linux-x64/deno',
  denoDirectory: '/cache/deno-dir',
  isAlreadySetUp: false,
  diagnostics: [],
};

const cleanups: Array<() => Promise<void>> = [];

afterEach(async () => {
  vi.unstubAllEnvs();
  await Promise.all(cleanups.splice(0).map((cleanup) => cleanup()));
});

/** A function standing in for `IMonitorCore.setUpDeno`. */
type SetUpDeno = (
  request: IDenoSetupRequest,
  listener: IDenoSetupListener,
) => Promise<IDenoSetupOutcome>;

/**
 * A core whose every method but `monitor.setUpDeno` fails if called.
 *
 * @param setUpDeno - the setup.
 */
function createFakeCore(setUpDeno: SetUpDeno): IStainlexCore {
  return {
    ...uncalledWorkspaceWatchAndConformanceMethods,
    version: '9.9.9',
    build: () => Promise.reject(new Error('unexpected')),
    lint: () => Promise.reject(new Error('unexpected')),
    transformSpec: () => Promise.reject(new Error('unexpected')),
    configSchema: {},
    stop: () => Promise.resolve(),
    kill: () => undefined,
    monitor: { ...uncalledWorkspaceWatchAndConformanceMethods.monitor, setUpDeno },
  };
}

/**
 * Runs `stainlex monitor setup` against a core, printing through the given reporter.
 *
 * @param args - the global flags, before `monitor setup`.
 * @param stainlexCore - the core.
 * @param reporter - captures what is printed.
 */
async function runWithCore(
  args: readonly string[],
  stainlexCore: IStainlexCore,
  reporter = new CapturingReporter(),
): Promise<ISetupCliRun> {
  const exitCode = await new CliProgramService(
    () => stainlexCore,
    reporter,
    new ExitCodeService(),
    new FakeHostProcess(),
  ).run(['node', 'stainlex', ...args, 'monitor', 'setup'], '/work');
  return { exitCode, stdout: reporter.stdout, stderr: reporter.stderr };
}

/** Runs the command against a fake setup that announces `setUpOutcome`'s URLs, then answers `outcome`. */
function runFakeSetup(
  args: readonly string[],
  outcome: IDenoSetupOutcome,
  requests: IDenoSetupRequest[] = [],
): Promise<ISetupCliRun> {
  return runWithCore(
    args,
    createFakeCore((request, listener) => {
      requests.push(request);
      outcome.fetchedUrls.forEach((url) => listener.onFetch(url));
      return Promise.resolve(outcome);
    }),
  );
}

describe('stainlex monitor setup (R2, task 1115)', () => {
  it('prints each URL before fetching it and the cache it wrote', async () => {
    const requests: IDenoSetupRequest[] = [];
    const { exitCode, stdout } = await runFakeSetup([], setUpOutcome, requests);

    expect(exitCode).toBe(ExitCode.success);
    expect(stdout).toBe(
      [
        `fetching ${zipUrl}`,
        `fetching ${registryUrl}`,
        `Deno: ${setUpOutcome.denoPath}`,
        `Script libraries: ${setUpOutcome.denoDirectory}`,
        '',
      ].join('\n'),
    );
    expect(requests).toEqual([
      { platform: process.platform, arch: process.arch, isBinaryOnly: false },
    ]);
  });

  it('prints a URL before the setup finishes', async () => {
    const reporter = new CapturingReporter();
    let printedWhenAnnounced = '';
    const core = createFakeCore((_request, listener) => {
      listener.onFetch(zipUrl);
      printedWhenAnnounced = reporter.stdout;
      return Promise.resolve(setUpOutcome);
    });

    await runWithCore([], core, reporter);

    expect(printedWhenAnnounced).toBe(`fetching ${zipUrl}
`);
  });

  it('announces each URL on stderr, before its fetch, under --format json', async () => {
    const reporter = new CapturingReporter();
    let stderrWhenAnnounced = '';
    const core = createFakeCore((_request, listener) => {
      listener.onFetch(zipUrl);
      stderrWhenAnnounced = reporter.stderr;
      return Promise.resolve(setUpOutcome);
    });

    const { stdout, stderr } = await runWithCore(['--format', 'json'], core, reporter);

    expect(stderrWhenAnnounced).toBe(`fetching ${zipUrl}
`);
    expect(stderr).toBe(`fetching ${zipUrl}
`);
    expect(JSON.parse(stdout)).toEqual(setUpOutcome);
  });

  it('exits 0 and fetches nothing when already set up', async () => {
    const { exitCode, stdout } = await runFakeSetup([], {
      ...setUpOutcome,
      fetchedUrls: [],
      isAlreadySetUp: true,
    });

    expect(exitCode).toBe(ExitCode.success);
    expect(stdout).toBe(`already set up at ${setUpOutcome.denoPath}\n`);
  });

  it('exits 1 with Monitor/DenoDownloadMismatch on a tampered download', async () => {
    const cacheDirectory = mkdtempSync(join(tmpdir(), 'stainlex-setup-cli-'));
    cleanups.push(() => {
      rmSync(cacheDirectory, { recursive: true, force: true });
      return Promise.resolve();
    });
    const pinned = denoPins.platforms.find(
      ({ platform, arch }) => platform === process.platform && arch === process.arch,
    );
    expect(pinned).toBeDefined();
    const handle: IScriptedServerHandle = await createScriptedServer().start([
      {
        method: 'GET',
        path: `/deno/${pinned?.asset ?? ''}`,
        responses: [
          {
            action: ScriptedAction.respond,
            status: 302,
            headers: { location: `/signed/${pinned?.asset ?? ''}?${signedQuery}` },
          },
        ],
      },
      {
        method: 'GET',
        path: `/signed/${pinned?.asset ?? ''}`,
        responses: [{ action: ScriptedAction.respond, status: 200, rawBody: 'not the pinned zip' }],
      },
    ]);
    cleanups.push(() => handle.stop());
    vi.stubEnv('STAINLEX_CACHE_DIR', cacheDirectory);
    vi.stubEnv('STAINLEX_DENO_DIR', '');
    vi.stubEnv('STAINLEX_DENO_RELEASE_URL', `${handle.origin}/deno`);
    const core = createStainlexCore({
      clock: { now: () => new Date('2026-12-11T00:00:00.000Z') },
      random: { nextFloat: () => 0.5 },
      monitorPartOverrides: {
        httpRequester: new LoopbackOnlyHttpRequester(new NodeHttpRequester(new FakeClock())),
        generatorVersion: '0.0.0',
      },
    });
    cleanups.push(() => core.stop());

    const { exitCode, stdout, stderr } = await runWithCore(['--format', 'json'], core);
    const outcome = JSON.parse(stdout) as IDenoSetupOutcome;

    expect(exitCode).toBe(ExitCode.failed);
    expect(stderr).toBe(
      `fetching ${handle.origin}/deno/${pinned?.asset ?? ''}
fetching ${handle.origin}/signed/${pinned?.asset ?? ''}
`,
    );
    expect(outcome.diagnostics.map(({ code }) => code)).toEqual(['Monitor/DenoDownloadMismatch']);
    expect(outcome.fetchedUrls).toEqual([
      `${handle.origin}/deno/${pinned?.asset ?? ''}`,
      `${handle.origin}/signed/${pinned?.asset ?? ''}`,
    ]);
    expect(stdout).not.toContain('?');
    expect(stdout).not.toContain('SECRET_SIGNATURE');
    expect(readdirSync(cacheDirectory)).not.toContain('deno-dir');
  });

  it('reports JSON under --format json', async () => {
    const { exitCode, stdout } = await runFakeSetup(['--format', 'json'], setUpOutcome);

    expect(exitCode).toBe(ExitCode.success);
    expect(JSON.parse(stdout)).toEqual(setUpOutcome);
  });

  it('leaves a signed redirect URL query out of stdout, stderr and JSON', async () => {
    const signedUrl = `https://example.invalid/signed/deno.zip?${signedQuery}`;
    const outcome = { ...setUpOutcome, fetchedUrls: [zipUrl, signedUrl] };

    const pretty = await runFakeSetup([], outcome);
    const json = await runFakeSetup(['--format', 'json'], outcome);

    expect(pretty.stdout).toContain('fetching https://example.invalid/signed/deno.zip\n');
    expect(pretty.stdout + pretty.stderr).not.toContain('?');
    expect(pretty.stdout + pretty.stderr).not.toContain('SECRET_SIGNATURE');
    expect(json.stderr).not.toContain('?');
    expect(json.stderr).not.toContain('SECRET_SIGNATURE');
    expect(json.stdout).not.toContain('?');
    expect(json.stdout).not.toContain('SECRET_SIGNATURE');
    expect((JSON.parse(json.stdout) as IDenoSetupOutcome).fetchedUrls).toEqual([
      zipUrl,
      'https://example.invalid/signed/deno.zip',
    ]);
  });

  it('exits 3 when stainlex itself faults', async () => {
    const stainlexCore = createFakeCore(() => Promise.reject(new Error('boom')));

    const { exitCode } = await runWithCore([], stainlexCore);

    expect(exitCode).toBe(ExitCode.internal);
  });
});
