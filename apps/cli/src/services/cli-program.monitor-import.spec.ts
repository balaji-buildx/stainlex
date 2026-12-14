import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

import { createStainlexCore, stainlexVersion } from '@stainlex/core';
import {
  type IRunscopeEnvironment,
  type IRunscopeTestExport,
  type IRunscopeTestSummary,
  NodeHttpRequester,
} from '@stainlex/monitor';
import {
  createScriptedServer,
  FakeClock,
  type IScriptedRoute,
  type IScriptedServerHandle,
  LoopbackOnlyHttpRequester,
  readExpectedImportFile,
  ScriptedAction,
} from '@stainlex/monitor/test-support';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { ExitCode } from '../enums/exit-code.enum.js';
import { CliProgramService } from './cli-program.service.js';
import { CapturingReporter, FakeHostProcess } from './cli-program.spec-support.js';
import { ExitCodeService } from './exit-code.service.js';

/** One `stainlex monitor import runscope` command line: its exit code and what it printed. */
interface IImportCliRun {
  exitCode: ExitCode;
  stdout: string;
  stderr: string;
}

const fixturesRoot = fileURLToPath(new URL('../../../../test/fixtures/runscope/', import.meta.url));
const buckets = ['coverage-bucket', 'checkout-bucket', 'auth-chain-bucket', 'scripted-bucket'];
const tokenVariable = 'RUNSCOPE_SPEC_TOKEN';
const token = 'sk_live_SENTINEL_TOKEN_961';
const outputDirectories: string[] = [];
const stops: Array<() => Promise<void>> = [];

afterEach(async () => {
  vi.unstubAllEnvs();
  await Promise.all(stops.splice(0).map((stop) => stop()));
  for (const directory of outputDirectories.splice(0)) {
    rmSync(directory, { recursive: true, force: true });
  }
});

/** @returns a new empty directory, removed after the spec. */
function createOutputDirectory(): string {
  const directory = mkdtempSync(join(tmpdir(), 'stainlex-import-'));
  outputDirectories.push(directory);
  return directory;
}

/** @returns every file under a directory, as `/`-separated paths relative to it, sorted. */
function listFiles(root: string, directory = root): string[] {
  return readdirSync(directory, { withFileTypes: true })
    .flatMap((entry) =>
      entry.isDirectory()
        ? listFiles(root, join(directory, entry.name))
        : [relative(root, join(directory, entry.name)).replaceAll('\\', '/')],
    )
    .sort();
}

/** @returns a fixture bucket's export files as a user passes them. */
function listBucketFiles(bucket: string): string[] {
  const directory = join(fixturesRoot, bucket);
  const schedulesPath = join(directory, 'schedules.json');
  return [
    join(directory, 'tests.json'),
    ...readdirSync(join(directory, 'environments'))
      .sort()
      .map((file) => join(directory, 'environments', file)),
    ...(existsSync(schedulesPath) ? [schedulesPath] : []),
  ];
}

/** @returns a parsed fixture file. */
function readFixture<TContent>(...segments: string[]): TContent {
  return JSON.parse(readFileSync(join(fixturesRoot, ...segments), 'utf8')) as TContent;
}

/** Runs one command line against the real core, whose monitor reaches only loopback hosts. */
async function runCli(args: readonly string[]): Promise<IImportCliRun> {
  const reporter = new CapturingReporter();
  const exitCode = await new CliProgramService(
    () =>
      createStainlexCore({
        clock: { now: () => new Date('2026-12-11T00:00:00.000Z') },
        random: { nextFloat: () => 0.5 },
        monitorPartOverrides: {
          httpRequester: new LoopbackOnlyHttpRequester(new NodeHttpRequester(new FakeClock())),
          generatorVersion: stainlexVersion,
        },
      }),
    reporter,
    new ExitCodeService(),
    new FakeHostProcess(),
  ).run(['node', 'stainlex', 'monitor', 'import', 'runscope', ...args], '/work');
  return { exitCode, stdout: reporter.stdout, stderr: reporter.stderr };
}

/** Serves the checkout bucket as a fake Runscope API under the key `checkout`. */
async function startFakeRunscope(): Promise<IScriptedServerHandle> {
  const respond = (
    value: IRunscopeTestSummary[] | IRunscopeTestExport | IRunscopeEnvironment[],
  ): IScriptedRoute['responses'] => [
    { action: ScriptedAction.respond, status: 200, rawBody: JSON.stringify({ data: value }) },
  ];
  const tests = readFixture<IRunscopeTestExport[]>('checkout-bucket', 'tests.json');
  const environments = ['production.json', 'shared.json'].map((file) =>
    readFixture<IRunscopeEnvironment>('checkout-bucket', 'environments', file),
  );
  const routes: IScriptedRoute[] = [
    {
      method: 'GET',
      path: '/buckets/checkout/tests',
      responses: respond(tests.map((test, index) => ({ id: `t${index}`, name: test.name }))),
    },
    ...tests.flatMap((test, index): IScriptedRoute[] => [
      { method: 'GET', path: `/buckets/checkout/tests/t${index}`, responses: respond(test) },
      {
        method: 'GET',
        path: `/buckets/checkout/tests/t${index}/schedules`,
        responses: [{ action: ScriptedAction.respond, status: 200, rawBody: '{"data":[]}' }],
      },
    ]),
    { method: 'GET', path: '/buckets/checkout/environments', responses: respond(environments) },
  ];
  const handle = await createScriptedServer().start(routes);
  stops.push(() => handle.stop());
  return handle;
}

describe('stainlex monitor import runscope (F48, task 961)', () => {
  it('imports the checkout bucket to the expected tree', async () => {
    const out = createOutputDirectory();
    const { exitCode, stdout } = await runCli([
      ...listBucketFiles('checkout-bucket'),
      '--out',
      out,
    ]);

    const expectedRoot = join(fixturesRoot, 'checkout-bucket', 'expected');
    expect(exitCode).toBe(ExitCode.success);
    expect(listFiles(out)).toEqual(listFiles(expectedRoot));
    for (const path of listFiles(expectedRoot)) {
      expect(readFileSync(join(out, path), 'utf8')).toBe(
        readExpectedImportFile(join(expectedRoot, path)),
      );
      expect(stdout).toContain(`Wrote ${out}/${path}`);
    }
  });

  it('writes nothing with --dry-run and prints the report', async () => {
    const out = createOutputDirectory();
    const { exitCode, stdout } = await runCli([
      ...listBucketFiles('checkout-bucket'),
      '--out',
      out,
      '--dry-run',
    ]);

    expect(exitCode).toBe(ExitCode.success);
    expect(listFiles(out)).toEqual([]);
    expect(stdout).toContain(`Would write ${out}/environments.yml`);
    expect(stdout).toContain(
      readExpectedImportFile(
        join(fixturesRoot, 'checkout-bucket', 'expected', 'runscope-import-report.md'),
      ),
    );
  });

  it('pulls with --bucket from the fake Runscope', async () => {
    vi.stubEnv(tokenVariable, token);
    const handle = await startFakeRunscope();
    const out = createOutputDirectory();
    const { exitCode, stdout, stderr } = await runCli([
      '--bucket',
      'checkout',
      '--token-env',
      tokenVariable,
      '--api-url',
      handle.origin,
      '--out',
      out,
    ]);

    const recorded = handle.listRecordedRequests();
    expect(exitCode).toBe(ExitCode.success);
    expect(listFiles(out)).toContain('payment-flow.monitor.yml');
    expect(readFileSync(join(out, 'runscope-import-report.md'), 'utf8')).toContain(
      'from bucket checkout.',
    );
    expect(recorded.every((entry) => entry.method === 'GET' && !entry.isUnmatched)).toBe(true);
    expect(recorded[0]?.headers.authorization).toBe(`Bearer ${token}`);
    const texts = [
      stdout,
      stderr,
      ...listFiles(out).map((path) => readFileSync(join(out, path), 'utf8')),
    ];
    expect(texts.filter((text) => text.includes(token))).toEqual([]);
  });

  it('refuses a run with no export file and no --bucket, naming both, and writes nothing', async () => {
    const out = createOutputDirectory();
    const { exitCode, stdout, stderr } = await runCli(['--out', out]);

    expect(exitCode).toBe(ExitCode.usage);
    expect(stdout).toBe('');
    expect(stderr).toBe(
      'error: Name the Runscope export files to read, or a bucket to pull with --bucket <key>.\n',
    );
    expect(listFiles(out)).toEqual([]);
  });

  it('exits 1 naming an existing file', async () => {
    const out = createOutputDirectory();
    writeFileSync(join(out, 'environments.yml'), 'mine\n');
    const { exitCode, stdout } = await runCli([
      ...listBucketFiles('checkout-bucket'),
      '--out',
      out,
    ]);

    expect(exitCode).toBe(ExitCode.failed);
    expect(stdout).toContain('Monitor/ImportTargetExists');
    expect(stdout).toContain('environments.yml already exists');
    expect(listFiles(out)).toEqual(['environments.yml']);
    expect(readFileSync(join(out, 'environments.yml'), 'utf8')).toBe('mine\n');
  });

  it('writes no sentinel secret into any imported file', async () => {
    for (const bucket of buckets) {
      const out = createOutputDirectory();
      const { exitCode, stdout } = await runCli([...listBucketFiles(bucket), '--out', out]);
      const planted = readFixture<string[]>(bucket, 'sentinels.json');
      const texts = [
        stdout,
        ...listFiles(out).map((path) => readFileSync(join(out, path), 'utf8')),
      ];

      expect(exitCode).toBe(ExitCode.success);
      expect(planted.length).toBeGreaterThan(0);
      expect(texts.flatMap((text) => planted.filter((secret) => text.includes(secret)))).toEqual(
        [],
      );
      expect(texts.filter((text) => text.includes('SENTINEL'))).toEqual([]);
    }
  });
});
