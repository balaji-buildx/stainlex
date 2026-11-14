/**
 * Test support of the target-python package (not shipped, not under `src/`): the offline Python venvs
 * and pytest runs the process specs share. It lives outside `src/` because a target's source may not
 * import the core or the tools.
 */
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { type IOutputFile, ToolchainKind } from '@stainlex/writer-kit';

import { EnvService, ToolchainService } from '../../../core/src/index.js';
import {
  planPythonSeed,
  PYTHON_VERSION,
  renderInstallRequirements,
} from '../../../../tools/seed-python-wheelhouse.mjs';

/** The repository root, where the seeded wheelhouse is. */
export const repositoryRoot = fileURLToPath(new URL('../../../../', import.meta.url));

/** A venv's Python, by platform. */
const venvPython = process.platform === 'win32' ? 'Scripts/python.exe' : 'bin/python';

/** Creating two venvs and installing the pinned wheels offline outlasts the unit default. */
export const installTimeoutMs = 240_000;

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
 * Creates a venv on the wheelhouse's Python and installs the pinned wheels for one Pydantic major,
 * offline, as the M4 Python e2e does.
 *
 * @param root - the scratch directory.
 * @param pydanticMajor - 1 or 2.
 * @returns the venv's Python.
 */
export function installPython(root: string, pydanticMajor: 1 | 2): string {
  const environment = join(root, `venv-pydantic-${pydanticMajor}`);
  const requirements = join(root, `requirements-${pydanticMajor}.txt`);
  writeFileSync(requirements, renderInstallRequirements(repositoryRoot, pydanticMajor));
  const { installFlags } = planPythonSeed(repositoryRoot, root);
  execFileSync(
    uv,
    ['venv', '--offline', '--no-python-downloads', '--python', PYTHON_VERSION, environment],
    {
      stdio: 'pipe',
    },
  );
  const python = join(environment, venvPython);
  execFileSync(uv, ['pip', 'install', ...installFlags, '--python', python, '-r', requirements], {
    stdio: 'pipe',
  });
  return python;
}

/**
 * Runs the runtime's pytest files against the written SDK's package. The SDK's own `addopts`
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
export function runPytest(python: string, sdkDirectory: string): string {
  const result = spawnSync(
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
      'tests',
    ],
    { cwd: sdkDirectory, encoding: 'utf8' },
  );
  if (result.status !== 0) {
    throw new Error(`pytest failed:
${result.stdout}
${result.stderr}`);
  }
  return result.stdout;
}
