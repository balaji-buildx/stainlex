import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { type IOutputFile, ToolchainKind } from '@stainlex/writer-kit';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { EnvService, ToolchainService } from '../../../../core/src/index.js';
import {
  planPythonSeed,
  PYTHON_VERSION,
  renderInstallRequirements,
  requirePythonWheelhouse,
} from '../../../../../tools/seed-python-wheelhouse.mjs';
import { buildFixtureModel } from '../../test/fixture-model.js';
import { createTestPythonModule, skeletonFixtureDirectory } from './python-fixture.spec-support.js';

const repositoryRoot = fileURLToPath(new URL('../../../../../', import.meta.url));
const runtimeTestsDirectory = fileURLToPath(new URL('../../runtime/tests/', import.meta.url));

/** The runtime's stand-in for the package name, which its tests import. */
const packageNamePlaceholder = /_stainlex_pkg/g;

/** The skeleton fixture's `targets.python.package_name`. */
const skeletonPackageName = 'acme';

/** A venv's Python, by platform. */
const venvPython = process.platform === 'win32' ? 'Scripts/python.exe' : 'bin/python';

/** Creating two venvs and installing the pinned wheels offline outlasts the unit default. */
const installTimeoutMs = 240_000;

const uv = new ToolchainService(new EnvService()).resolve(ToolchainKind.uv);

/**
 * Writes files under a directory.
 *
 * @param directory - the directory.
 * @param files - the files, by their paths from `directory`.
 */
function writeFiles(directory: string, files: readonly IOutputFile[]): void {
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
function installPython(root: string, pydanticMajor: 1 | 2): string {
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
 * Runs the runtime's pytest files against the written SDK's package.
 *
 * @param python - the venv's Python.
 * @param sdkDirectory - the written SDK.
 * @returns pytest's report.
 */
function runPytest(python: string, sdkDirectory: string): string {
  return execFileSync(
    python,
    [
      '-I',
      '-m',
      'pytest',
      '-v',
      '-p',
      'no:cacheprovider',
      '-o',
      'asyncio_mode=auto',
      '-o',
      'pythonpath=src',
      'tests',
    ],
    { cwd: sdkDirectory, encoding: 'utf8', stdio: 'pipe' },
  );
}

describe('the Python runtime, tested offline with pytest (M5 tasks 405 and 406)', () => {
  let root: string;
  let sdkDirectory: string;
  let pythons: Map<1 | 2, string>;

  beforeAll(async () => {
    requirePythonWheelhouse(repositoryRoot);
    const model = await buildFixtureModel(skeletonFixtureDirectory, ['python']);
    const files = await createTestPythonModule().pythonWriter.write(model, {
      generatorVersion: '0.0.0-test',
    });
    root = mkdtempSync(join(tmpdir(), 'stainlex-python-runtime-'));
    sdkDirectory = join(root, 'sdk');
    writeFiles(sdkDirectory, files);
    writeFiles(
      sdkDirectory,
      readdirSync(runtimeTestsDirectory).map((name) => ({
        path: `tests/${name}`,
        content: readFileSync(join(runtimeTestsDirectory, name), 'utf8').replace(
          packageNamePlaceholder,
          skeletonPackageName,
        ),
      })),
    );
    pythons = new Map([
      [2, installPython(root, 2)],
      [1, installPython(root, 1)],
    ]);
  }, installTimeoutMs);

  afterAll(() => {
    rmSync(root, { recursive: true, force: true });
  });

  it.each([2, 1] as const)(
    'passes under Pydantic v%i: the four array formats, nested brackets, path_template escaping, a float timeout, the retries and the headers',
    (pydanticMajor) => {
      const python = pythons.get(pydanticMajor) ?? '';
      const installedVersion = execFileSync(
        python,
        ['-I', '-c', 'import pydantic; print(pydantic.VERSION)'],
        { encoding: 'utf8' },
      );
      const report = runPytest(python, sdkDirectory);

      expect(installedVersion.startsWith(`${pydanticMajor}.`)).toBe(true);

      expect(report).toContain('test_qs.py::test_each_array_format[repeat-a=1&a=2] PASSED');
      expect(report).toContain('test_qs.py::test_each_array_format[comma-a=1,2] PASSED');
      expect(report).toContain('test_qs.py::test_each_array_format[brackets-a[]=1&a[]=2] PASSED');
      expect(report).toContain('test_qs.py::test_each_array_format[indices-a[0]=1&a[1]=2] PASSED');
      expect(report).toContain('test_qs.py::test_nested_mapping_uses_brackets_or_dots PASSED');
      expect(report).toContain(
        'test_utils.py::TestPathTemplate::test_path_values_are_percent_encoded PASSED',
      );
      expect(report).toContain(
        'test_timeout_annotations.py::test_every_timeout_argument_accepts_a_float_an_httpx_timeout_none_or_not_given PASSED',
      );
      for (const retriesTaken of [0, 1, 2, 3]) {
        expect(report).toContain(
          `test_retries.py::test_backoff_delay_stays_in_the_jitter_band[${retriesTaken}] PASSED`,
        );
      }
      expect(report).toContain(
        'test_retries.py::test_a_retry_after_above_sixty_seconds_falls_back_to_backoff PASSED',
      );
      expect(report).toContain('test_retries.py::test_two_retries_make_three_attempts PASSED');
      expect(report).toContain(
        'test_retries.py::test_two_retries_make_three_attempts_on_the_async_client PASSED',
      );
      expect(report).toContain('test_headers.py::test_the_six_platform_headers PASSED');
      expect(report).toContain(
        'test_retries.py::test_each_failed_attempt_is_logged_as_the_reference_logs_it PASSED',
      );
      expect(report).toContain(
        'test_retries.py::test_each_failed_attempt_is_logged_as_the_reference_logs_it_on_the_async_client PASSED',
      );
      expect(report).toContain(
        'test_headers.py::test_one_idempotency_key_is_reused_across_retries_of_a_non_get_call PASSED',
      );
      expect(report).toContain(
        'test_pages.py::test_an_async_paginator_is_awaitable_and_iterable PASSED',
      );
      expect(report).not.toMatch(/FAILED|ERROR/);
    },
  );

  it.each([2, 1] as const)(
    'imports each runtime module first under Pydantic v%i, as a caller may: `_files` and `_utils` import each other',
    (pydanticMajor) => {
      const modules = [
        '_files',
        '_qs',
        '_utils',
        '_utils._transform',
        '_compat',
        '_types',
        '_models',
        '_base_client',
      ];
      const importEach = modules
        .map(
          (module) =>
            `subprocess.run([sys.executable, '-I', '-c', 'import sys; sys.path.insert(0, "src"); import ${skeletonPackageName}.${module}'], check=True)`,
        )
        .join('; ');

      expect(() =>
        execFileSync(
          pythons.get(pydanticMajor) ?? '',
          ['-I', '-c', `import subprocess, sys; ${importEach}`],
          {
            cwd: sdkDirectory,
            stdio: 'pipe',
          },
        ),
      ).not.toThrow();
    },
  );
});
