import { createHash } from 'node:crypto';
import { cpSync, existsSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { createRequire } from 'node:module';
import { createServer } from 'node:net';
import { delimiter, join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  ChildProcessService,
  childProcessKillGraceMs,
  EnvService,
  type IChildProcessOutcome,
} from '@stainlex/core';
import { createMockServerModule } from '@stainlex/mock-server';
import { Ajv } from 'ajv';

import type { IJsonReport } from '../../apps/cli/src/interfaces/i-json-report.js';
import { conformanceResultSchema } from '../../apps/cli/src/schemas/conformance-result.schema.js';
import { cliResultSchema } from '../../apps/cli/src/schemas/cli-result.schema.js';
import {
  compileStrictly,
  type ICompileOutcome,
} from '../../packages/targets/typescript/src/services/typescript-compile.spec-support.js';

/**
 * What the end-to-end suites share: running the built CLI and the toolchain as child processes,
 * copying a fixture into a scratch directory, hashing an output tree and running a generated SDK's
 * own tests against Prism.
 *
 * The CLI runs from its build output under plain Node (`apps/cli/dist/main.js`), exactly as a user
 * runs it; `pnpm check` builds before it runs the suites.
 *
 * Every child process runs asynchronously through `ChildProcessService`, with a time limit that
 * kills its whole process tree. A blocking spawn would stop the event loop that drains Prism's
 * output, and a hung Jest or Prism would hang the suite instead of failing it. A timed-out CLI is
 * sent SIGTERM first and given a longer grace than its own, so it can kill its own check commands
 * (which run in their own process groups) before its group is killed.
 *
 * Each suite copies its fixture below its own directory under `test/e2e/.tmp`, so suites that run
 * in parallel never clear each other's scratch copies.
 */

export const repositoryRoot = fileURLToPath(new URL('../../', import.meta.url));
const cliPath = join(repositoryRoot, 'apps/cli/dist/main.js');
const scratchRoot = join(repositoryRoot, 'test/e2e/.tmp');
const nodeRequire = createRequire(import.meta.url);
const childProcessService = new ChildProcessService(new EnvService(), childProcessKillGraceMs * 5);

/** How long one child process may run before its tree is killed and the test fails. */
const childTimeoutMs = 240_000;

/** A test's own limit: above one child's and its kill grace, so the child's timeout reports a hang. */
export const testTimeoutMs = 300_000;

/**
 * The cap on the CLI's kept output: its `--format json` document, a few KB for a fixture. A
 * document cut by the cap would fail `JSON.parse` loudly rather than pass silently.
 */
const cliOutputLimitChars = 1_000_000;

/** The cap on other commands' kept output: enough to read a failure. */
const toolOutputLimitChars = 20_000;

/** The counts of Jest's `--json` result that the suites check. */
export interface IJestSummary {
  /** Whether every test suite passed. */
  success: boolean;
  /** How many tests ran. */
  numTotalTests: number;
  /** How many passed. */
  numPassedTests: number;
  /** How many failed. */
  numFailedTests: number;
}

/** What a run of a generated SDK's own Jest suite against Prism reported. */
export interface IGeneratedTestRun {
  /** How Jest ended and what it printed. */
  run: IChildProcessOutcome;
  /** Jest's `--json` result, read from its output file; `null` when Jest wrote none. */
  report: IJestSummary | null;
}

/** One CLI run: how it ended and its result, validated against the published result schema. */
export interface ICliRun {
  /** How the CLI ended and what it printed. */
  outcome: IChildProcessOutcome;
  /** Its `--format json` result. */
  result: IJsonReport;
}

/**
 * One item a feature spec documents, such as an error status or a pagination kind, and the scenario
 * that proves it (F20 acceptance 1, M2b task 85).
 */
export interface IDocumentedItemScenario {
  /** The item, as a failure names it: `status 418`, `handler break`. */
  item: string;
  /** The id of the scenario that must pass for it. */
  scenarioId: string;
}

/** One JS runtime the matrix looks for: its name and the executable found, or `null` when absent. */
export interface IRuntimeCandidate {
  /** `node 24`, `node 22`, `bun` or `deno`. */
  name: string;
  /** The absolute path of the executable, or `null` when the runtime was not found. */
  executable: string | null;
}

/** What the matrix records for one runtime: the scenario counts, or the reason it is a gap. */
export interface IRuntimeMatrixEntry extends IRuntimeCandidate {
  /** The report's `<name> <--version output>`, or an empty string for the default Node and for a gap. */
  runtime: string;
  /** How many scenarios ran; `0` for a gap. */
  total: number;
  /** How many passed. */
  passed: number;
  /** How many failed. */
  failed: number;
  /** Each failed scenario as `<id>: <its failures>`, in the report's order: the cause to record. */
  failures: string[];
  /** Whether the run exits `1`: a scenario failed or a contract row is uncovered. */
  isFailing: boolean;
  /** Why the runtime was not run; an empty string when it was. */
  gap: string;
}

/** The Node major M2b's matrix also ran, found in an nvm-managed install. */
const matrixNodeMajor = 22;

/** The file name of a runtime executable on this platform. */
const executableSuffix = process.platform === 'win32' ? '.exe' : '';

/**
 * Reads one environment variable through `EnvService`, matching its name case-insensitively
 * because Windows spells `PATH` as `Path`.
 *
 * @param name - the variable's upper-case name.
 * @returns its value, or an empty string when unset.
 */
function readEnvironmentVariable(name: string): string {
  const environment = new EnvService().resolveChildEnvironment({});
  const key = Object.keys(environment).find((candidate) => candidate.toUpperCase() === name);
  return (key === undefined ? undefined : environment[key]) ?? '';
}

/**
 * Finds an executable on `PATH`. A `.cmd` shim is not an executable the runner accepts, so only
 * the real binary counts.
 *
 * @param name - the runtime's command name.
 * @returns its absolute path, or `null`.
 */
function findOnPath(name: string): string | null {
  const directories = readEnvironmentVariable('PATH')
    .split(delimiter)
    .filter((entry) => entry !== '');
  const found = directories
    .map((directory) => join(directory, `${name}${executableSuffix}`))
    .find((candidate) => existsSync(candidate));
  return found ?? null;
}

/**
 * Finds the newest nvm-managed Node of the matrix's second major, the way M2b's runner is given it.
 *
 * @returns the path of its `node` executable, or `null` when nvm or that major is absent.
 */
function findNvmNode(): string | null {
  const nvmHomeVariable = readEnvironmentVariable('NVM_HOME');
  const nvmHome =
    nvmHomeVariable === '' ? join(readEnvironmentVariable('LOCALAPPDATA'), 'nvm') : nvmHomeVariable;
  if (!existsSync(nvmHome)) {
    return null;
  }
  const newest = readdirSync(nvmHome)
    .filter((entry) => entry.startsWith(`v${matrixNodeMajor}.`))
    .sort((left, right) => left.localeCompare(right, 'en', { numeric: true }))
    .at(-1);
  const executable = newest === undefined ? '' : join(nvmHome, newest, `node${executableSuffix}`);
  return existsSync(executable) ? executable : null;
}

/**
 * Looks for every runtime of the matrix without installing or fetching any (TS-13).
 *
 * @returns Node of the running major (always found), Node 22, Bun and Deno, in that order.
 */
export function discoverRuntimes(): IRuntimeCandidate[] {
  return [
    { name: `node ${process.versions.node.split('.')[0]}`, executable: process.execPath },
    { name: `node ${matrixNodeMajor}`, executable: findNvmNode() },
    { name: 'bun', executable: findOnPath('bun') },
    { name: 'deno', executable: findOnPath('deno') },
  ];
}

/**
 * Runs the whole conformance suite on one runtime through the built CLI, or records its absence.
 *
 * @param cwd - where the CLI runs.
 * @param candidate - the runtime.
 * @returns its counts, or a gap entry when the runtime was not found.
 * @throws Error when the CLI neither passes nor reports failures (it exits other than `0` or `1`).
 */
export async function runConformanceOnRuntime(
  cwd: string,
  candidate: IRuntimeCandidate,
): Promise<IRuntimeMatrixEntry> {
  const empty = { runtime: '', total: 0, passed: 0, failed: 0, failures: [] };
  if (candidate.executable === null) {
    return { ...candidate, ...empty, isFailing: false, gap: 'not found on PATH or under nvm' };
  }
  const outcome = await runCli(cwd, [
    'conformance',
    '--target',
    'typescript',
    '--runtime',
    candidate.executable,
    '--format',
    'json',
  ]);
  if (outcome.exitCode !== 0 && outcome.exitCode !== 1) {
    throw new Error(
      `conformance on ${candidate.name} exited ${outcome.exitCode}: ${outcome.output}`,
    );
  }
  const parsed: unknown = JSON.parse(outcome.stdout);
  if (!validateConformanceResult(parsed)) {
    throw new Error(
      `the conformance result does not fit its schema: ${ajv.errorsText(validateConformanceResult.errors)}`,
    );
  }
  const report = parsed;
  const failures = report.results
    .filter(({ isPassed }) => !isPassed)
    .map(({ id, failures: messages }) => `${id}: ${messages.join('; ')}`);
  return {
    ...candidate,
    runtime: report.runtime ?? '',
    total: report.results.length,
    passed: report.results.length - failures.length,
    failed: failures.length,
    failures,
    isFailing: report.isFailing,
    gap: '',
  };
}

/** The codes only `build` can raise: its target's check commands, which `lint` never runs. */
export const checkCommandCodes: readonly string[] = ['LinterCommandError', 'TestCommandError'];

const ajv = new Ajv({ allErrors: true });
const validateCliResult = ajv.compile(cliResultSchema);
const validateConformanceResult = ajv.compile(conformanceResultSchema);

/**
 * Returns a suite's scratch directory, `test/e2e/.tmp/<suite>`.
 *
 * @param suite - the suite's directory name.
 * @returns the directory; it is not created.
 */
export function resolveSuiteScratchRoot(suite: string): string {
  return join(scratchRoot, suite);
}

/**
 * Copies a fixture, workspace file included, into a fresh scratch directory.
 *
 * @param fixtureDirectory - the fixture.
 * @param directory - the scratch directory; anything already there is removed first.
 * @returns the scratch directory.
 */
export function copyFixture(fixtureDirectory: string, directory: string): string {
  rmSync(directory, { recursive: true, force: true });
  cpSync(fixtureDirectory, directory, { recursive: true });
  return directory;
}

/**
 * Runs the CLI with `--format json` and validates its result against `cliResultSchema`, the schema
 * `stainlex schema --result` prints (F42 acceptance 5).
 *
 * @param cwd - where it runs.
 * @param args - the command line after `stainlex`, without `--format`.
 * @returns how it ended and its result.
 */
export async function runJson(cwd: string, args: readonly string[]): Promise<ICliRun> {
  const outcome = await runCli(cwd, [...args, '--format', 'json']);
  const parsed: unknown = JSON.parse(outcome.stdout);
  if (!validateCliResult(parsed)) {
    throw new Error(
      `the result does not fit the result schema: ${ajv.errorsText(validateCliResult.errors)}`,
    );
  }
  return { outcome, result: parsed };
}

/**
 * Drops the findings only a build's check commands raise.
 *
 * @param result - a `build` result.
 * @returns its other findings, in order.
 */
export function withoutCheckCommandFindings(result: IJsonReport): IJsonReport['diagnostics'] {
  return result.diagnostics.filter(({ code }) => !checkCommandCodes.includes(code));
}

/**
 * Runs the built `stainlex` CLI under plain Node.
 *
 * @param cwd - where it runs.
 * @param args - the command line after `stainlex`.
 * @returns how it ended and what it printed.
 */
export function runCli(cwd: string, args: readonly string[]): Promise<IChildProcessOutcome> {
  return childProcessService.run({
    command: process.execPath,
    args: [cliPath, ...args],
    cwd,
    environment: {},
    timeoutMs: childTimeoutMs,
    outputLimitChars: cliOutputLimitChars,
    isEnvironmentIsolated: false,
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
export function runBin(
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
    isEnvironmentIsolated: false,
  });
}

/**
 * Runs any command as a child process under the suite's time and output limits.
 *
 * @param command - the executable.
 * @param args - its arguments.
 * @param cwd - where it runs.
 * @returns how it ended and what it printed.
 */
export function runTool(
  command: string,
  args: readonly string[],
  cwd: string,
): Promise<IChildProcessOutcome> {
  return childProcessService.run({
    command,
    args,
    cwd,
    environment: {},
    timeoutMs: childTimeoutMs,
    outputLimitChars: toolOutputLimitChars,
    isEnvironmentIsolated: false,
  });
}

/**
 * Lists every file below a directory as a POSIX path relative to it.
 *
 * @param root - the directory.
 * @returns the paths, sorted by code unit.
 */
export function listFiles(root: string): string[] {
  return readdirSync(root, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => relative(root, join(entry.parentPath, entry.name)).split(sep).join('/'))
    .sort();
}

/**
 * Type-checks a built SDK, as it sits on disk, under both kinds of consumer's flags (R35): the
 * SDK's own, then a tsconfig that sets only `strict`, with `skipLibCheck` off. Its `src/` and
 * generated `tests/` are checked, the tests against the SDK's own entry point.
 *
 * @param outputPath - the directory the build wrote the SDK to.
 * @param scratchDirectory - an existing directory to compile in, kept apart from the build.
 * @param packageName - the SDK's package name, which its generated tests import.
 * @returns tsc's exit status and its output, which is empty on success.
 */
export function compileBuiltSdk(
  outputPath: string,
  scratchDirectory: string,
  packageName: string,
): ICompileOutcome {
  const files = listFiles(outputPath).map((path) => ({
    path,
    content: readFileSync(join(outputPath, path), 'utf8'),
  }));
  return compileStrictly(files, scratchDirectory, packageName);
}

/**
 * Hashes a tree: SHA-256 over its sorted `(path, bytes)` pairs.
 *
 * @param root - the directory.
 * @returns the hex digest.
 */
export function hashTree(root: string): string {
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
 * Runs a generated SDK's own Jest suite against Prism serving its bundled spec, with
 * `TEST_API_BASE_URL` pointing at it.
 *
 * @param outputPath - the generated SDK.
 * @param resultPath - where Jest writes its full `--json` result: only a bounded tail of a child's
 *   output is kept.
 * @returns how Jest ended and its result, `null` when it wrote none.
 */
export async function runGeneratedTests(
  outputPath: string,
  resultPath: string,
): Promise<IGeneratedTestRun> {
  const { mockServer } = createMockServerModule(childProcessService);
  const handle = await mockServer.start(
    join(outputPath, 'scripts/mock-spec.json'),
    await findFreePort(),
  );
  try {
    const run = await runBin(
      'jest/bin/jest',
      ['--ci', '--json', `--outputFile=${resultPath}`, 'tests'],
      outputPath,
      { TEST_API_BASE_URL: handle.baseUrl },
    );
    const report = existsSync(resultPath)
      ? (JSON.parse(readFileSync(resultPath, 'utf8')) as IJestSummary)
      : null;
    return { run, report };
  } finally {
    await handle.stop();
  }
}
