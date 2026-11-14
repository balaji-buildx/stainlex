import { cpSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import {
  createStainlexCore,
  CryptoRandom,
  EnvService,
  type IConformanceReport,
  type IStainlexCore,
  ScenarioOutcomeKind,
  SystemClock,
  ToolchainService,
} from '@stainlex/core';
import { ToolchainKind } from '@stainlex/writer-kit';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import {
  listFiles,
  repositoryRoot,
  resolveSuiteScratchRoot,
  runTool,
  testTimeoutMs,
} from './e2e-support.js';
import { readEnvironmentVariable } from './e2e-runtime-matrix.js';
import { scenariosDirectory } from '../../packages/conformance/src/index.js';
import {
  describePrereleaseInterpreter,
  planPythonSeed,
  PYTHON_VERSION,
  renderInstallRequirements,
  requirePythonWheelhouse,
  resolvePythonEnvironment,
} from '../../tools/seed-python-wheelhouse.mjs';

/**
 * M4 task 325, end to end: the Python walking skeleton passes conformance scenario
 * `client/f10-acceptance-1` (both halves) through its own Python driver, offline.
 *
 * @remarks
 * - The skeleton refuses most of `packages/conformance/fixtures/client-core` (environments,
 *   idempotency, header options, other methods), so the run uses its reduction,
 *   `test/fixtures/target-python/client-core`: what the scenario exercises, under the fixture name the
 *   scenario names. It and the two scenario files are copied into this suite's scratch directory and
 *   given to the core as its conformance directories, so the package's own fixtures, and the
 *   TypeScript run over them, are untouched.
 * - The driver's Python is a uv virtual environment on the seeded {@link PYTHON_VERSION} interpreter
 *   (`.cache/uv-python`, through `resolvePythonEnvironment`), with every pinned wheel installed from
 *   the seeded wheelhouse alone (`--offline --no-index --require-hashes`, task 324). It reaches the
 *   `python` toolchain through `STAINLEX_TOOLCHAIN_PYTHON`.
 * - A machine without a seeded wheelhouse fails here, naming `pnpm seed:python`; one without uv
 *   fails with `Toolchain/NotFound`, never a raw spawn error.
 * - `pnpm check` runs it on {@link PYTHON_VERSION} under Pydantic v2. A `pnpm check:matrix` cell
 *   (`tools/check-matrix.mjs`) runs it on another Python and Pydantic major, through
 *   `STAINLEX_MATRIX_PYTHON` and `STAINLEX_MATRIX_PYDANTIC`.
 */

/** The scenarios this suite runs: the two halves of F10 acceptance 1. */
const scenarioFileNames: readonly string[] = ['f10-acceptance-1-a.yml', 'f10-acceptance-1-b.yml'];

/** The matrix cell's Python, or by default the one the wheelhouse is seeded for. */
const matrixPythonVersion = readEnvironmentVariable('STAINLEX_MATRIX_PYTHON');
const pythonVersion = matrixPythonVersion === '' ? PYTHON_VERSION : matrixPythonVersion;

/** The matrix cell's Pydantic major, or by default v2. */
const pydanticMajor = readEnvironmentVariable('STAINLEX_MATRIX_PYDANTIC') === '1' ? 1 : 2;

/** Why this cell cannot run: Pydantic v2 on a prerelease seeded interpreter; otherwise `null`. */
const prereleaseReason =
  pydanticMajor === 2 ? describePrereleaseInterpreter(repositoryRoot, pythonVersion) : null;

/** The title of the conformance case, carrying the skip reason when there is one. */
const bothHalvesTitle =
  prereleaseReason === null
    ? 'runs both halves, and both pass'
    : `runs both halves, and both pass (skipped: ${prereleaseReason})`;

/** The variable the toolchain service reads the `python` executable from. */
const pythonToolchainVariable = 'STAINLEX_TOOLCHAIN_PYTHON';

const scratchRoot = resolveSuiteScratchRoot('m4-python-skeleton');

/**
 * Lays out the conformance directories: the two scenarios and the reduced fixture.
 *
 * @returns the scenarios, fixtures and built fixtures directories.
 */
function layOutConformanceDirectories(): Record<
  'scenariosDirectory' | 'fixturesDirectory' | 'builtFixturesDirectory',
  string
> {
  const conformanceRoot = join(scratchRoot, 'conformance');
  const scenarioRowDirectory = join(conformanceRoot, 'scenarios', 'client');
  mkdirSync(scenarioRowDirectory, { recursive: true });
  for (const fileName of scenarioFileNames) {
    cpSync(join(scenariosDirectory, 'client', fileName), join(scenarioRowDirectory, fileName));
  }
  cpSync(
    join(repositoryRoot, 'test', 'fixtures', 'target-python', 'client-core'),
    join(conformanceRoot, 'fixtures', 'client-core'),
    { recursive: true },
  );
  return {
    scenariosDirectory: join(conformanceRoot, 'scenarios'),
    fixturesDirectory: join(conformanceRoot, 'fixtures'),
    builtFixturesDirectory: join(conformanceRoot, '.fixtures'),
  };
}

/**
 * Creates the driver's virtual environment and installs the pinned wheels into it, offline.
 *
 * @returns the environment's Python executable.
 */
async function installDriverPython(): Promise<string> {
  const uv = new ToolchainService(new EnvService()).resolve(ToolchainKind.uv);
  requirePythonWheelhouse(repositoryRoot);
  const environmentDirectory = join(scratchRoot, 'venv');
  const requirementsPath = join(scratchRoot, 'requirements.txt');
  writeFileSync(requirementsPath, renderInstallRequirements(repositoryRoot, pydanticMajor));
  const { installFlags } = planPythonSeed(repositoryRoot, scratchRoot);
  const created = await runTool(
    uv,
    ['venv', '--offline', '--no-python-downloads', '--python', pythonVersion, environmentDirectory],
    scratchRoot,
    resolvePythonEnvironment(repositoryRoot),
  );
  expect(created.exitCode, created.output).toBe(0);
  const python = join(
    environmentDirectory,
    process.platform === 'win32' ? 'Scripts/python.exe' : 'bin/python',
  );
  const installed = await runTool(
    uv,
    ['pip', 'install', ...installFlags, '--python', python, '-r', requirementsPath],
    scratchRoot,
  );
  expect(installed.exitCode, installed.output).toBe(0);
  return python;
}

describe('M4 Python walking skeleton: client/f10-acceptance-1 through the Python driver', () => {
  let core: IStainlexCore;
  let report: IConformanceReport;

  beforeAll(async () => {
    rmSync(scratchRoot, { recursive: true, force: true });
    mkdirSync(scratchRoot, { recursive: true });
    const conformanceDirectories = layOutConformanceDirectories();
    vi.stubEnv(pythonToolchainVariable, await installDriverPython());
    core = createStainlexCore({
      clock: new SystemClock(),
      random: new CryptoRandom(),
      conformanceDirectories,
    });
    report = await core.runConformance({
      target: 'python',
      scenarioPatterns: ['client/f10-acceptance-1-*'],
      runtime: null,
      isIsolated: false,
    });
  }, testTimeoutMs);

  afterAll(async () => {
    await core.stop();
    vi.unstubAllEnvs();
  });

  it.skipIf(prereleaseReason !== null)(bothHalvesTitle, () => {
    expect(report.results.map(({ id }) => id)).toEqual([
      'f10-acceptance-1-a',
      'f10-acceptance-1-b',
    ]);
    for (const result of report.results) {
      expect(result.outcome, JSON.stringify(result)).toBe(ScenarioOutcomeKind.pass);
    }
    expect(report.isFailing).toBe(false);
  });

  it('builds the skeleton SDK beside its Python driver', () => {
    const fixtureRoot = join(
      scratchRoot,
      'conformance',
      '.fixtures',
      'python-default',
      'client-core',
    );
    expect(readdirSync(join(fixtureRoot, 'sdk', 'src', 'acme')).sort()).toContain('_client.py');
    expect(readdirSync(join(fixtureRoot, 'conformance')).sort()).toEqual([
      'driver.py',
      'name-map.json',
    ]);
  });

  it("writes no TypeScript text: Python's README and api.md and the language-neutral artefacts beside the Python source", () => {
    const sdkRoot = join(
      scratchRoot,
      'conformance',
      '.fixtures',
      'python-default',
      'client-core',
      'sdk',
    );
    const paths = listFiles(sdkRoot);
    expect(paths.filter((path) => !path.startsWith('src/'))).toEqual([
      '.github/workflows/ci.yml',
      '.python-version',
      '.stats.yml',
      'Brewfile',
      'LICENSE',
      'README.md',
      'api.md',
      'noxfile.py',
      'pyproject.toml',
      'scripts/bootstrap',
      'scripts/format',
      'scripts/lint',
      'scripts/mock',
      'scripts/test',
      'scripts/utils/ruffen-docs.py',
      'tests/__init__.py',
      'tests/api_resources/__init__.py',
      'tests/api_resources/test_cards.py',
      'tests/conftest.py',
      'tests/test_client.py',
      'tests/utils.py',
    ]);
    const typeScriptText = /TypeScript|npm install|yarn|import .* from '/;
    for (const path of paths) {
      expect(readFileSync(join(sdkRoot, path), 'utf8'), path).not.toMatch(typeScriptText);
    }
  });
});
