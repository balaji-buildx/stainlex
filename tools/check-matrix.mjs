#!/usr/bin/env node
// `pnpm check:matrix`: the Python and Go conformance gates across the runtime matrix (M4 task 327; M5
// tasks 426 and 465 make its cells green; task 520-G moves the Go cells off the M4 skeleton). It is not part of `pnpm check` or the pre-push
// hook, which run one version per language (the defaults of the specs: Python 3.14 × Pydantic v2, and the
// Go on `PATH`, 1.27.3).
//
// The cells, declared once in `matrixLegs`:
// - Python: the lowest version a new SDK declares (`>= 3.9`, `defaultRequiresPython`) and the highest
//   (3.14), each under Pydantic v2 and v1. Pydantic v1 does not support 3.14, so that cell is skipped,
//   as the reference SDK's `scripts/test` skips it (M5 design §3.0.4, item 4). Each cell runs the whole
//   conformance gate, `f22-acceptance-1` (M5 task 426), whose counts and exception list are the same on
//   every cell. The cell reaches the conformance driver's prepare commands in `STAINLEX_PYTHON_VERSION`
//   and `STAINLEX_PYDANTIC_MAJOR` (proposed names), which `@stainlex/core` reads.
// - Go: the `go` directive a new SDK declares (`1.22`, `defaultGoLanguageVersion`), at its patch release
//   1.22.12 (M5 Go plan, task 465), and the pinned 1.27.3 (`pinnedGoVersion`), each on the v1 and the v2 Go
//   SDK surface (`enable_v2` picks it; `code_style` only agrees or conflicts). Each cell runs the M5b Go
//   conformance gate of its surface, `f23-acceptance-1` (gate 463 on v2, 464 on v1), whose counts and
//   exception lists are the same at both versions (task 468). The surface reaches the spec in
//   `STAINLEX_MATRIX_GO_SURFACE` (a proposed name, for the user to confirm), which runs that surface's
//   gate only.
//
// Each cell runs its spec in its own Vitest process, with the cell in `STAINLEX_PYTHON_VERSION` and
// `STAINLEX_PYDANTIC_MAJOR`, or `STAINLEX_MATRIX_GO` and `STAINLEX_MATRIX_GO_SURFACE`. Before that the cell's interpreter is looked up,
// offline: uv is asked for the Python (`uv python find`, never a download), and a Go version is found
// when it is the `go` on `PATH` or its `golang.org/toolchain` module is in the seeded module cache, which
// `GOTOOLCHAIN=go<version>` then switches to without the network. A cell whose interpreter is missing
// fails with `Toolchain/NotFound` and its install hint, and the next cell still runs: every cell is
// reported, and the command exits 1 when any failed.
//
// It imports `@stainlex/core`'s build, so it builds first.
//
// Usage: pnpm check:matrix

import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import process from 'node:process';
import { fileURLToPath, pathToFileURL } from 'node:url';

import { pydanticMajorVariable, pythonVersionVariable } from '@stainlex/core';
import { ToolchainKind } from '@stainlex/writer-kit';

import {
  createMachineProbes,
  describeMissingPython,
  describeMissingVersion,
  pinnedGoVersion,
  resolveToolchain,
} from './check-toolchains.mjs';

const pythonSpec = 'test/e2e/m5-python-conformance.e2e.spec.ts';
const goSpec = 'test/e2e/m5-go-conformance.e2e.spec.ts';

/**
 * One Python cell.
 *
 * @param {string} version - the Python version.
 * @param {1 | 2} pydanticMajor - the Pydantic major.
 * @param {string} skipReason - why the cell is not run; empty when it is.
 * @returns {import('./interfaces/toolchain-check.interface.ts').IMatrixLeg} the cell.
 */
function pythonLeg(version, pydanticMajor, skipReason = '') {
  return {
    name: `Python ${version} × Pydantic v${String(pydanticMajor)}`,
    toolchain: ToolchainKind.python,
    version,
    specPath: pythonSpec,
    environment: {
      [pythonVersionVariable]: version,
      [pydanticMajorVariable]: String(pydanticMajor),
    },
    skipReason,
  };
}

/**
 * One Go cell.
 *
 * @param {string} version - the Go version.
 * @param {'v1' | 'v2'} surface - the Go SDK surface.
 * @returns {import('./interfaces/toolchain-check.interface.ts').IMatrixLeg} the cell.
 */
function goLeg(version, surface) {
  return {
    name: `Go ${version} × ${surface}`,
    toolchain: ToolchainKind.go,
    version,
    specPath: goSpec,
    environment: { STAINLEX_MATRIX_GO: version, STAINLEX_MATRIX_GO_SURFACE: surface },
    skipReason: '',
  };
}

/** Every cell of the matrix, in the order it runs and is reported. */
export const matrixLegs = [
  pythonLeg('3.9', 2),
  pythonLeg('3.9', 1),
  pythonLeg('3.14', 2),
  pythonLeg('3.14', 1, 'Pydantic v1 does not support Python 3.14.'),
  goLeg('1.22.12', 'v1'),
  goLeg('1.22.12', 'v2'),
  goLeg(pinnedGoVersion, 'v1'),
  goLeg(pinnedGoVersion, 'v2'),
];

/**
 * Looks a cell's interpreter up, offline.
 *
 * @param {import('./interfaces/toolchain-check.interface.ts').IMatrixLeg} leg - the cell.
 * @param {import('./interfaces/toolchain-check.interface.ts').IToolchainProbes} probes - the machine.
 * @returns {string | null} the `Toolchain/NotFound` line when it is missing, otherwise `null`.
 */
export function findLegProblem(leg, probes) {
  if (leg.toolchain === ToolchainKind.python) {
    const uv = resolveToolchain(probes, ToolchainKind.uv);
    if (uv.executable === null) {
      return uv.problem;
    }
    return probes.findPython(uv.executable, leg.version) === null
      ? describeMissingPython(leg.version)
      : null;
  }
  const go = resolveToolchain(probes, ToolchainKind.go);
  if (go.executable === null) {
    return go.problem;
  }
  const localVersion = probes.readGoVersion(go.executable);
  if (localVersion === `go${leg.version}` || probes.hasSeededGoToolchain(leg.version)) {
    return null;
  }
  return describeMissingVersion(
    `Go ${leg.version}`,
    `The go on PATH is ${localVersion}, and the offline module cache holds no golang.org/toolchain module for ${leg.version}. Put Go ${leg.version} on PATH (https://go.dev/dl), or seed its toolchain module with \`pnpm seed:go\` once.`,
  );
}

/**
 * Runs every cell: a skipped cell is reported, a cell whose interpreter is missing fails without
 * running, and every other cell runs its spec.
 *
 * @param {readonly import('./interfaces/toolchain-check.interface.ts').IMatrixLeg[]} legs - the cells.
 * @param {import('./interfaces/toolchain-check.interface.ts').IToolchainProbes} probes - the machine.
 * @param {(leg: import('./interfaces/toolchain-check.interface.ts').IMatrixLeg) => boolean} runLeg -
 *   runs one cell's spec and says whether it passed.
 * @returns {import('./interfaces/toolchain-check.interface.ts').IMatrixOutcome[]} each cell's outcome,
 *   in order.
 */
export function runMatrix(legs, probes, runLeg) {
  return legs.map((leg) => {
    if (leg.skipReason !== '') {
      return { name: leg.name, status: 'skip', detail: leg.skipReason };
    }
    const problem = findLegProblem(leg, probes);
    if (problem !== null) {
      return { name: leg.name, status: 'fail', detail: problem };
    }
    return { name: leg.name, status: runLeg(leg) ? 'pass' : 'fail', detail: '' };
  });
}

/**
 * Runs one cell's spec in its own Vitest process, with the cell's variables, its output shown as it
 * runs.
 *
 * @param {import('./interfaces/toolchain-check.interface.ts').IMatrixLeg} leg - the cell.
 * @returns {boolean} whether the spec passed.
 */
function runLegSpec(leg) {
  const repositoryRoot = fileURLToPath(new URL('..', import.meta.url));
  const vitestPackage = createRequire(import.meta.url).resolve('vitest/package.json');
  console.log(`\n── ${leg.name} ──`);
  const run = spawnSync(
    process.execPath,
    [join(dirname(vitestPackage), 'vitest.mjs'), 'run', '--project', 'e2e', leg.specPath],
    { cwd: repositoryRoot, stdio: 'inherit', env: { ...process.env, ...leg.environment } },
  );
  return run.status === 0;
}

if (process.argv[1] !== undefined && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const outcomes = runMatrix(matrixLegs, createMachineProbes(), runLegSpec);
  console.log('\ncheck:matrix');
  for (const { name, status, detail } of outcomes) {
    console.log(`${status.toUpperCase().padEnd(4)}  ${name}${detail === '' ? '' : `: ${detail}`}`);
  }
  if (outcomes.some(({ status }) => status === 'fail')) {
    process.exitCode = 1;
  }
}
