import { createHash } from 'node:crypto';
import {
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { createRequire } from 'node:module';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { dirname, join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  ChildProcessService,
  childProcessKillGraceMs,
  EnvService,
  type IChildProcessOutcome,
} from '@stainlex/core';
import { createMockServerModule } from '@stainlex/mock-server';
import { Ajv } from 'ajv';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

/**
 * The M0 acceptance criterion (phase 1 plan §3), end to end: an unchanged `stainless.yml` and spec,
 * `stainlex build`, and a TypeScript SDK that type-checks, passes its own tests against Prism, is
 * byte-identical on rebuild, and has every unhonoured key reported.
 *
 * The CLI runs from its build output under plain Node (`apps/cli/dist/main.js`), exactly as a user
 * runs it; `pnpm check` builds before it runs this suite.
 *
 * Each scenario copies the fixture into `test/e2e/.tmp/<scenario>`, except 4c, which copies it under
 * the operating system's temp directory, outside the repository with no `node_modules` above it: a
 * build's lint and test steps take their toolchain from stainlex's own installation (ruling G42),
 * so where the SDK is written must not matter. Steps 2 and 3 run tsc and Jest on the output
 * directly, from stainlex's root `node_modules`, as a developer working inside the repository
 * would.
 *
 * Every child process runs asynchronously through `ChildProcessService`, with a time limit that
 * kills its whole process tree. A blocking spawn would stop the event loop that drains Prism's
 * output, and a hung Jest or Prism would hang the suite instead of failing it. A timed-out CLI is
 * sent SIGTERM first and given a longer grace than its own, so it can kill its own check commands
 * (which run in their own process groups) before its group is killed.
 */

const repositoryRoot = fileURLToPath(new URL('../../', import.meta.url));
const cliPath = join(repositoryRoot, 'apps/cli/dist/main.js');
const fixtureDirectory = join(repositoryRoot, 'test/fixtures/acme/m0');
const scratchRoot = join(repositoryRoot, 'test/e2e/.tmp');
const hostedCheckerPath = join(repositoryRoot, 'tools/check-no-hosted-stainless.mjs');
const outputRelativePath = 'out/typescript';
const nodeRequire = createRequire(import.meta.url);
const childProcessService = new ChildProcessService(new EnvService(), childProcessKillGraceMs * 5);

/** How long one child process may run before its tree is killed and the test fails. */
const childTimeoutMs = 240_000;

/** A test's own limit: above one child's and its kill grace, so the child's timeout reports a hang. */
const testTimeoutMs = 300_000;

/**
 * The cap on the CLI's kept output: its `--format json` document, a few KB for this fixture. A
 * document cut by the cap would fail `JSON.parse` loudly rather than pass silently.
 */
const cliOutputLimitChars = 1_000_000;

/** The cap on other commands' kept output: enough to read a failure. */
const toolOutputLimitChars = 20_000;

/**
 * Copies the acme fixture, workspace file included, into a fresh scratch directory.
 *
 * @param scenario - the scratch directory's path below `test/e2e/.tmp`.
 * @returns the scratch directory.
 */
function copyFixture(scenario: string): string {
  const directory = join(scratchRoot, scenario);
  rmSync(directory, { recursive: true, force: true });
  cpSync(fixtureDirectory, directory, { recursive: true });
  return directory;
}

/**
 * Runs the built `stainlex` CLI under plain Node.
 *
 * @param cwd - where it runs.
 * @param args - the command line after `stainlex`.
 * @returns how it ended and what it printed.
 */
function runCli(cwd: string, args: readonly string[]): Promise<IChildProcessOutcome> {
  return childProcessService.run({
    command: process.execPath,
    args: [cliPath, ...args],
    cwd,
    environment: {},
    timeoutMs: childTimeoutMs,
    outputLimitChars: cliOutputLimitChars,
  });
}

/**
 * Runs a package bin from stainlex's root installation, the way the build's check steps do.
 *
 * @param bin - the bin's module specifier, for example `typescript/bin/tsc`.
 * @param args - its arguments.
 * @param cwd - where it runs.
 * @param environment - variables to set on top of the inherited environment.
 * @returns how it ended and what it printed.
 */
function runBin(
  bin: string,
  args: readonly string[],
  cwd: string,
  environment: Readonly<Record<string, string>> = {},
): Promise<IChildProcessOutcome> {
  return childProcessService.run({
    command: process.execPath,
    args: [nodeRequire.resolve(bin), ...args],
    cwd,
    environment,
    timeoutMs: childTimeoutMs,
    outputLimitChars: toolOutputLimitChars,
  });
}

/**
 * Runs the hosted-Stainless checker over a generated SDK.
 *
 * @param sdkPath - the SDK's directory.
 * @returns how it ended and what it printed.
 */
function runHostedCheck(sdkPath: string): Promise<IChildProcessOutcome> {
  return childProcessService.run({
    command: process.execPath,
    args: [hostedCheckerPath, '--root', sdkPath, '--sdk-output'],
    cwd: repositoryRoot,
    environment: {},
    timeoutMs: childTimeoutMs,
    outputLimitChars: toolOutputLimitChars,
  });
}

/**
 * Lists every file below a directory as a POSIX path relative to it.
 *
 * @param root - the directory.
 * @returns the paths, sorted by code unit.
 */
function listFiles(root: string): string[] {
  return readdirSync(root, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => relative(root, join(entry.parentPath, entry.name)).split(sep).join('/'))
    .sort();
}

/**
 * Hashes a tree: SHA-256 over its sorted `(path, bytes)` pairs.
 *
 * @param root - the directory.
 * @returns the hex digest.
 */
function hashTree(root: string): string {
  const hash = createHash('sha256');
  for (const path of listFiles(root)) {
    hash.update(`${path}\0`);
    hash.update(readFileSync(join(root, path)));
    hash.update('\0');
  }
  return hash.digest('hex');
}

/**
 * Asks the operating system for a free localhost port.
 *
 * @returns the port, already released.
 */
async function findFreePort(): Promise<number> {
  const server = createServer();
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const address = server.address();
  await new Promise<void>((resolve) => server.close(() => resolve()));
  if (address === null || typeof address === 'string') {
    throw new Error('no TCP address was assigned');
  }
  return address.port;
}

/**
 * Rewrites the scenario's `stainless.yml`.
 *
 * @param directory - the scenario directory.
 * @param edit - turns the fixture's text into the variant's.
 */
function editConfig(directory: string, edit: (text: string) => string): void {
  const configPath = join(directory, 'stainless.yml');
  writeFileSync(configPath, edit(readFileSync(configPath, 'utf8')));
}

/**
 * Lists the temporary or backup directories the output writer may leave beside an output path.
 *
 * @param outputPath - the output path.
 * @returns the names of any leftovers.
 */
function listWriterLeftovers(outputPath: string): string[] {
  return readdirSync(dirname(outputPath)).filter((name) => name.includes('.stainlex-'));
}

/**
 * Pulls the fenced TypeScript blocks out of a Markdown document.
 *
 * @param markdown - the README.
 * @returns each block's code, in order.
 */
function extractTypeScriptBlocks(markdown: string): string[] {
  return [...markdown.matchAll(/```(?:ts|typescript)\n([\s\S]*?)```/g)].map(
    (match) => match[1] ?? '',
  );
}

describe('M0 walking skeleton: stainlex build on the acme fixture', () => {
  let mainDirectory = '';
  let outputPath = '';
  let firstBuild: IChildProcessOutcome;
  let firstHash = '';

  beforeAll(async () => {
    rmSync(scratchRoot, { recursive: true, force: true });
    mkdirSync(scratchRoot, { recursive: true });
    mainDirectory = copyFixture('main');
    outputPath = join(mainDirectory, outputRelativePath);
    firstBuild = await runCli(mainDirectory, ['build', '--format', 'json']);
    firstHash = existsSync(outputPath) ? hashTree(outputPath) : '';
  }, testTimeoutMs);

  afterAll(() => {
    rmSync(scratchRoot, { recursive: true, force: true });
  });

  it(
    '1. `stainlex build --format json` exits 0, writes out/typescript and validates against `schema --result`',
    async () => {
      expect(firstBuild.stderr).toBe('');
      expect(firstBuild.exitCode).toBe(0);
      expect(existsSync(join(outputPath, 'package.json'))).toBe(true);
      expect(existsSync(join(outputPath, 'src/index.ts'))).toBe(true);
      // The fixture's spec has one endpoint the config leaves unbound on purpose: endpoint accounting
      // reports it as a Note (F6), which is below every threshold but `note`.
      const report: unknown = JSON.parse(firstBuild.stdout);
      expect(report).toEqual({
        schemaVersion: 1,
        isFailing: false,
        diagnostics: [
          expect.objectContaining({ code: 'Endpoint/NotConfigured', severity: 'note' }),
        ],
        writtenTargets: [
          {
            target: 'typescript',
            outputPath: outputRelativePath,
            fileCount: listFiles(outputPath).length,
          },
        ],
        failedTargets: [],
        error: null,
      });
      expect(listWriterLeftovers(outputPath)).toEqual([]);
      const schemaRun = await runCli(mainDirectory, ['schema', '--result']);
      expect(schemaRun.exitCode).toBe(0);
      const validate = new Ajv({ allErrors: true }).compile(JSON.parse(schemaRun.stdout) as object);
      const isValid = validate(report);
      expect(validate.errors ?? []).toEqual([]);
      expect(isValid).toBe(true);
    },
    testTimeoutMs,
  );

  it(
    '2. `tsc --noEmit -p out/typescript` exits 0',
    async () => {
      const run = await runBin('typescript/bin/tsc', ['--noEmit', '-p', outputPath], mainDirectory);
      expect(run.stdout).toBe('');
      expect(run.exitCode).toBe(0);
    },
    testTimeoutMs,
  );

  it(
    '3. with Prism on the bundled spec, Jest runs out/typescript/tests with TEST_API_BASE_URL and all 4 tests pass',
    async () => {
      const { mockServer } = createMockServerModule();
      const handle = await mockServer.start(
        join(outputPath, 'scripts/mock-spec.json'),
        await findFreePort(),
      );
      try {
        // The full result is read from a file: only a bounded tail of a child's output is kept.
        const resultPath = join(mainDirectory, 'jest-result.json');
        const run = await runBin(
          'jest/bin/jest',
          ['--ci', '--json', `--outputFile=${resultPath}`, 'tests'],
          outputPath,
          { TEST_API_BASE_URL: handle.baseUrl },
        );
        expect(run.timedOut).toBe(false);
        expect(run.exitCode).toBe(0);
        const report: unknown = JSON.parse(readFileSync(resultPath, 'utf8'));
        expect(report).toMatchObject({
          success: true,
          numTotalTests: 4,
          numPassedTests: 4,
          numFailedTests: 0,
        });
      } finally {
        await handle.stop();
      }
    },
    testTimeoutMs,
  );

  it(
    '4. a second build gives the same SHA-256 over the sorted (path, bytes) list',
    async () => {
      expect(firstHash).not.toBe('');
      const secondBuild = await runCli(mainDirectory, ['build', '--format', 'json']);
      expect(secondBuild.exitCode).toBe(0);
      expect(hashTree(outputPath)).toBe(firstHash);
    },
    testTimeoutMs,
  );

  it(
    '4a. a build from a copy at another absolute path gives the same SHA-256 (no path or cwd leaks)',
    async () => {
      const elsewhereDirectory = copyFixture('elsewhere/deeper/acme');
      const run = await runCli(elsewhereDirectory, ['build', '--format', 'json']);
      expect(run.exitCode).toBe(0);
      expect(hashTree(join(elsewhereDirectory, outputRelativePath))).toBe(firstHash);
    },
    testTimeoutMs,
  );

  it(
    '4b. a build whose test step fails leaves the previous output untouched (Review Focus 4)',
    async () => {
      // Built and verified identical to the first build by 4a.
      const directory = join(scratchRoot, 'elsewhere/deeper/acme');
      const previousOutputPath = join(directory, outputRelativePath);
      // Without client_settings the SDK has no API key, so Prism answers 401 to every generated
      // test: the lint step passes and the test step fails.
      editConfig(directory, (text) => text.replace('client_settings:', 'client_setings:'));

      const run = await runCli(directory, ['build', '--format', 'json']);

      expect(run.exitCode).toBe(1);
      const report: unknown = JSON.parse(run.stdout);
      expect(report).toMatchObject({ writtenTargets: [], failedTargets: ['typescript'] });
      expect(run.stdout).toContain('"code": "TestCommandError"');
      expect(run.stdout).not.toContain('"code": "LinterCommandError"');
      expect(hashTree(previousOutputPath)).toBe(firstHash);
      expect(listWriterLeftovers(previousOutputPath)).toEqual([]);
    },
    testTimeoutMs,
  );

  it(
    '4c. a build outside the repository, with no node_modules above it, gives the same SHA-256',
    async () => {
      const outsideRoot = mkdtempSync(join(tmpdir(), 'stainlex-e2e-outside-'));
      try {
        const directory = join(outsideRoot, 'acme');
        cpSync(fixtureDirectory, directory, { recursive: true });
        const run = await runCli(directory, ['build', '--format', 'json']);
        expect(run.stdout).not.toMatch(/"code": "(LinterCommandError|TestCommandError)"/);
        expect(run.exitCode).toBe(0);
        expect(hashTree(join(directory, outputRelativePath))).toBe(firstHash);
      } finally {
        rmSync(outsideRoot, { recursive: true, force: true });
      }
    },
    testTimeoutMs,
  );

  it(
    '5. adding `pagination: []` exits 1 with Config/NotYetHonoured at error severity naming F13',
    async () => {
      const directory = copyFixture('pagination');
      editConfig(directory, (text) => `${text}pagination: []\n`);
      const run = await runCli(directory, ['build', '--format', 'json']);
      expect(run.exitCode).toBe(1);
      const report: unknown = JSON.parse(run.stdout);
      expect(report).toMatchObject({
        diagnostics: expect.arrayContaining([
          expect.objectContaining({
            code: 'Config/NotYetHonoured',
            severity: 'error',
            message: expect.stringContaining('F13') as unknown,
          }),
        ]) as unknown,
        failedTargets: [],
        error: null,
      });
      // The exit comes from the F13 finding alone: both check steps passed.
      expect(run.stdout).not.toMatch(/"code": "(LinterCommandError|TestCommandError)"/);
    },
    testTimeoutMs,
  );

  it(
    '6. renaming client_settings to client_setings gives one Config/UndocumentedKey warning and exits 0',
    async () => {
      const directory = copyFixture('misspelt-client-settings');
      editConfig(directory, (text) => text.replace('client_settings:', 'client_setings:'));
      // `lint`, not `build`: without client_settings the SDK has no API-key option, so the spec's
      // bearer security makes Prism answer 401 and the generated tests fail (4b), a failed step
      // that exits 1 whatever the diagnostics say. `lint` runs the same stages up to the SDK model,
      // so the exit code here is the diagnostics' alone.
      const run = await runCli(directory, ['lint', '--format', 'json']);
      expect(run.exitCode).toBe(0);
      expect(run.stdout.match(/"code": "Config\/UndocumentedKey"/g)).toHaveLength(1);
      const report: unknown = JSON.parse(run.stdout);
      expect(report).toMatchObject({
        diagnostics: expect.arrayContaining([
          expect.objectContaining({ code: 'Config/UndocumentedKey', severity: 'warning' }),
        ]) as unknown,
      });
    },
    testTimeoutMs,
  );

  it(
    '7. the hosted-Stainless check passes on out/typescript, and package.json has no dependencies',
    async () => {
      const run = await runHostedCheck(outputPath);
      expect(run.exitCode).toBe(0);
      const packageManifest: unknown = JSON.parse(
        readFileSync(join(outputPath, 'package.json'), 'utf8'),
      );
      expect(packageManifest).not.toHaveProperty('dependencies');
    },
    testTimeoutMs,
  );

  it(
    '7a. the hosted-Stainless check really scans the SDK: a planted identifier fails it',
    async () => {
      const plantedPath = join(outputPath, 'src/planted.ts');
      writeFileSync(plantedPath, "export const registry = 'https://pkg.stainless.com/acme';\n");
      try {
        const run = await runHostedCheck(outputPath);
        expect(run.exitCode).toBe(1);
        expect(run.stdout).toContain("src/planted.ts: contains 'pkg.stainless.com'");
      } finally {
        rmSync(plantedPath);
      }
    },
    testTimeoutMs,
  );

  // Only the Usage block is a complete module. The later blocks are lithic-style prose fragments:
  // they use top-level await and reuse `client` and `response` from earlier blocks, so they cannot
  // compile on their own or together.
  it(
    'the README usage snippet type-checks against the generated SDK',
    async () => {
      const readme = readFileSync(join(outputPath, 'README.md'), 'utf8');
      const blocks = extractTypeScriptBlocks(readme);
      expect(blocks.length).toBeGreaterThan(0);
      const usageBlock = blocks[0] ?? '';
      expect(usageBlock).toContain("from 'acme'");
      const checkDirectory = join(mainDirectory, 'readme-check');
      mkdirSync(checkDirectory, { recursive: true });
      writeFileSync(join(checkDirectory, 'usage.ts'), usageBlock);
      writeFileSync(
        join(checkDirectory, 'tsconfig.json'),
        `${JSON.stringify({ extends: `../${outputRelativePath}/tsconfig.json`, include: ['usage.ts'] }, null, 2)}\n`,
      );
      const run = await runBin(
        'typescript/bin/tsc',
        ['--noEmit', '-p', checkDirectory],
        mainDirectory,
      );
      expect(run.stdout).toBe('');
      expect(run.exitCode).toBe(0);
    },
    testTimeoutMs,
  );
});
