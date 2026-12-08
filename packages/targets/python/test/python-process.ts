/**
 * Test support of the target-python package (not shipped, not under `src/`): the offline Python venvs
 * and pytest runs the process specs share. It lives outside `src/` because a target's source may not
 * import the core or the tools.
 */
import { execFile, spawn } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';

import { type IOutputFile, ToolchainKind } from '@stainlex/writer-kit';
import { beforeEach } from 'vitest';

import type { IPytestRun } from './i-pytest-run.js';

import { EnvService, resolvePythonRuntimeLeg, ToolchainService } from '../../../core/src/index.js';
import {
  describePrereleaseInterpreter,
  planPythonSeed,
  renderInstallRequirements,
  resolvePythonEnvironment,
} from '../../../../tools/seed-python-wheelhouse.mjs';

/** The repository root, where the seeded wheelhouse is. */
export const repositoryRoot = fileURLToPath(new URL('../../../../', import.meta.url));

/**
 * The Python the process specs' venvs are created on: the runtime leg's, which
 * `STAINLEX_PYTHON_VERSION` names (M5 task 426), else 3.14, the highest seeded. The specs pick each
 * venv's Pydantic major themselves.
 */
const pythonVersion = resolvePythonRuntimeLeg(
  new EnvService().resolveProcessEnvironment(),
).pythonVersion;

/**
 * Why the seeded {@link pythonVersion} interpreter cannot run Pydantic v2 work, or `null` when it is
 * a final release (as with uv 0.10.2, which CI pins).
 */
export const prereleasePythonReason = describePrereleaseInterpreter(repositoryRoot, pythonVersion);

/**
 * The one gate for a prerelease seeded interpreter, registered in every process spec that imports
 * this module: each Pydantic v2 case (its name says `Pydantic v2`) is skipped, visibly and with the
 * reason, instead of failing at the first model. A final-release interpreter skips nothing, so the
 * specs' strict PASSED assertions always run there.
 */
beforeEach((context) => {
  if (prereleasePythonReason !== null && context.task.name.includes('Pydantic v2')) {
    context.skip(prereleasePythonReason);
  }
});

/** A venv's Python, by platform. */
const venvPython = process.platform === 'win32' ? 'Scripts/python.exe' : 'bin/python';

/** Creating two venvs and installing the pinned wheels offline outlasts the unit default. */
export const installTimeoutMs = 240_000;

/** What a finished child process left: its exit code and what it wrote. */
export interface IProcessOutcome {
  readonly status: number;
  readonly stdout: string;
  readonly stderr: string;
}

/**
 * Runs a program and resolves with its stdout, rejecting on a non-zero exit. Unlike `execFileSync` it
 * leaves the worker's event loop free: a venv install outlasts birpc's 60 s RPC timeout, and a blocked
 * worker makes vitest report an unhandled `onTaskUpdate` error and exit 1.
 */
export const execFileText = promisify(execFile);

/**
 * Runs a program like `spawnSync`: resolves with its exit code, stdout and stderr whether it exits 0
 * or not, without blocking the worker's event loop. It rejects only when the program cannot start.
 *
 * @param file - the program.
 * @param args - its arguments.
 * @param options - the working directory.
 * @returns what the program left.
 */
export function spawnCapture(
  file: string,
  args: readonly string[],
  options: { readonly cwd?: string } = {},
): Promise<IProcessOutcome> {
  return new Promise((resolve, reject) => {
    execFile(file, args, { ...options, encoding: 'utf8' }, (error, stdout, stderr) => {
      if (error === null) {
        resolve({ status: 0, stdout, stderr });
      } else if (typeof error.code === 'number') {
        resolve({ status: error.code, stdout, stderr });
      } else {
        reject(new Error(`could not run ${file}: ${error.message}`, { cause: error }));
      }
    });
  });
}

const uv = new ToolchainService(new EnvService()).resolve(ToolchainKind.uv);

/**
 * Writes files under a directory.
 *
 * @param directory - the directory.
 * @param files - the files, by their paths from `directory`.
 */
export function writeFiles(directory: string, files: readonly IOutputFile[]): void {
  for (const file of files) {
    mkdirSync(dirname(join(directory, file.path)), { recursive: true });
    writeFileSync(join(directory, file.path), file.content);
  }
}

/**
 * Creates a venv on the seeded {@link pythonVersion} interpreter (`.cache/uv-python`, never a Python
 * on `PATH`) and installs the pinned wheels for one Pydantic major, offline, as the M4 Python e2e does.
 *
 * @param root - the scratch directory.
 * @param pydanticMajor - 1 or 2.
 * @returns the venv's Python.
 */
export async function installPython(root: string, pydanticMajor: 1 | 2): Promise<string> {
  const environment = join(root, `venv-pydantic-${pydanticMajor}`);
  const requirements = join(root, `requirements-${pydanticMajor}.txt`);
  writeFileSync(requirements, renderInstallRequirements(repositoryRoot, pydanticMajor));
  const { installFlags } = planPythonSeed(repositoryRoot, root);
  const seededPython = {
    env: new EnvService().resolveChildEnvironment(resolvePythonEnvironment(repositoryRoot)),
  };
  await execFileText(
    uv,
    ['venv', '--offline', '--no-python-downloads', '--python', pythonVersion, environment],
    seededPython,
  );
  const python = join(environment, venvPython);
  await execFileText(uv, [
    'pip',
    'install',
    ...installFlags,
    '--python',
    python,
    '-r',
    requirements,
  ]);
  return python;
}

/**
 * Creates a venv with no package on the seeded {@link pythonVersion} interpreter, offline, for a spec
 * that only parses Python.
 *
 * @param root - the scratch directory.
 * @returns the venv's Python.
 */
export async function createBarePython(root: string): Promise<string> {
  const environment = join(root, 'venv-bare');
  await execFileText(
    uv,
    ['venv', '--offline', '--no-python-downloads', '--python', pythonVersion, environment],
    { env: new EnvService().resolveChildEnvironment(resolvePythonEnvironment(repositoryRoot)) },
  );
  return join(environment, venvPython);
}

/**
 * Runs the runtime's pytest files against the written SDK's package, beside the SDK's own
 * `test_client.py`; its resource tests, which need a mock server, are left to `runGeneratedPytest`.
 * The SDK's own `addopts`
 * (`-n auto`, which needs pytest-xdist) are cleared: the offline venv does not install xdist.
 *
 * The SDK's `filterwarnings = ["error"]` stays, with one narrow exception: CPython's `platform` module
 * runs `ver` on Windows (`platform._syscmd_ver`, reached by `platform.platform()` once WMI is slow or
 * refused), and under load that child can be garbage-collected before it is reaped, which warns
 * `subprocess N is still running`. The runtime reads the platform exactly as the observed SDKs do, so
 * the warning is the host's, not the runtime's; Linux and macOS never reach `ver`. The filter matches
 * only a `ResourceWarning` whose message starts with `subprocess `.
 *
 * @param python - the venv's Python.
 * @param sdkDirectory - the written SDK.
 * @returns pytest's report.
 */
export async function runPytest(python: string, sdkDirectory: string): Promise<string> {
  const result = await spawnCapture(
    python,
    [
      '-I',
      '-m',
      'pytest',
      '-v',
      '-p',
      'no:cacheprovider',
      '-o',
      'addopts=',
      '-o',
      'asyncio_mode=auto',
      '-o',
      'pythonpath=src',
      '-W',
      'ignore:subprocess :ResourceWarning',
      '--ignore=tests/api_resources',
      'tests',
    ],
    { cwd: sdkDirectory },
  );
  if (result.status !== 0) {
    throw new Error(`pytest failed:
${result.stdout}
${result.stderr}`);
  }
  return result.stdout;
}

/** How long a generated suite may run before it is killed, below the spec's own timeout. */
const generatedPytestTimeoutMs = 180_000;

/**
 * Runs an SDK's generated suite with pytest against a server at `baseUrl` (`TEST_API_BASE_URL`),
 * asynchronously, so a mock served from the calling process keeps answering. Every collected test
 * runs, the `aiohttp` client's among them (the wheelhouse holds `aiohttp` and `httpx-aiohttp`), and
 * `-rs` prints each skip's reason, so a caller can hold every skip to a documented one (task 431).
 *
 * @param python - the venv's Python.
 * @param sdkDirectory - the written SDK.
 * @param baseUrl - the mock's URL.
 * @param selection - what pytest runs, after its options: the whole `tests` folder by default.
 * @returns pytest's exit code and its report, stdout then stderr; a killed run's code is `null`.
 */
export function runGeneratedPytest(
  python: string,
  sdkDirectory: string,
  baseUrl: string,
  selection: readonly string[] = ['tests'],
): Promise<IPytestRun> {
  const child = spawn(
    python,
    [
      '-m',
      'pytest',
      '-v',
      '-p',
      'no:cacheprovider',
      '-o',
      'addopts=',
      '-o',
      'asyncio_mode=auto',
      '-o',
      'pythonpath=src .',
      '-rs',
      ...selection,
    ],
    {
      cwd: sdkDirectory,
      env: new EnvService().resolveChildEnvironment({ TEST_API_BASE_URL: baseUrl }),
    },
  );
  let report = '';
  child.stdout.on('data', (chunk: Buffer) => (report += chunk.toString('utf8')));
  child.stderr.on('data', (chunk: Buffer) => (report += chunk.toString('utf8')));
  const timer = setTimeout(() => child.kill(), generatedPytestTimeoutMs);
  return new Promise((resolve) =>
    child.on('close', (code) => {
      clearTimeout(timer);
      resolve({ code, report });
    }),
  );
}
