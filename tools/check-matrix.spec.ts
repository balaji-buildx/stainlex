import { ToolchainNotFoundException } from '@stainlex/core';
import { ToolchainKind } from '@stainlex/writer-kit';
import { describe, expect, it } from 'vitest';

import { findLegProblem, matrixLegs, runMatrix } from './check-matrix.mjs';
import type { IMatrixLeg, IToolchainProbes } from './interfaces/toolchain-check.interface.ts';

/**
 * Probes of a machine with uv and Go 1.27.3 on `PATH`, no other Python or Go, and an unseeded Go
 * toolchain module: the matrix's own interpreters are all missing, whatever this machine has.
 *
 * @param overrides - the probes the case changes.
 * @returns the probes.
 */
function bareProbes(overrides: Partial<IToolchainProbes> = {}): IToolchainProbes {
  return {
    resolve: (kind) => `/bin/${kind}`,
    findPython: () => null,
    readGoVersion: () => 'go1.27.3',
    hasSeededGoToolchain: () => false,
    ...overrides,
  };
}

/**
 * Finds the one cell of the matrix with this name.
 *
 * @param name - the cell's name.
 * @returns the cell.
 */
function requireLeg(name: string): IMatrixLeg {
  const leg = matrixLegs.find((candidate) => candidate.name === name);
  if (leg === undefined) {
    throw new Error(`no matrix cell named ${name}`);
  }
  return leg;
}

describe('pnpm check:matrix (M4 task 327, M5 task 426)', () => {
  it('declares the lowest and highest Python × Pydantic v2 and v1 on the Python conformance gate, and the Go directive version and 1.27.3, each × v1 and v2 on the Go conformance gate (520-G)', () => {
    expect(
      matrixLegs.map(({ name, specPath, environment, skipReason }) => ({
        name,
        specPath,
        environment,
        skipReason,
      })),
    ).toEqual([
      {
        name: 'Python 3.9 × Pydantic v2',
        specPath: 'test/e2e/m5-python-conformance.e2e.spec.ts',
        environment: { STAINLEX_PYTHON_VERSION: '3.9', STAINLEX_PYDANTIC_MAJOR: '2' },
        skipReason: '',
      },
      {
        name: 'Python 3.9 × Pydantic v1',
        specPath: 'test/e2e/m5-python-conformance.e2e.spec.ts',
        environment: { STAINLEX_PYTHON_VERSION: '3.9', STAINLEX_PYDANTIC_MAJOR: '1' },
        skipReason: '',
      },
      {
        name: 'Python 3.14 × Pydantic v2',
        specPath: 'test/e2e/m5-python-conformance.e2e.spec.ts',
        environment: { STAINLEX_PYTHON_VERSION: '3.14', STAINLEX_PYDANTIC_MAJOR: '2' },
        skipReason: '',
      },
      {
        name: 'Python 3.14 × Pydantic v1',
        specPath: 'test/e2e/m5-python-conformance.e2e.spec.ts',
        environment: { STAINLEX_PYTHON_VERSION: '3.14', STAINLEX_PYDANTIC_MAJOR: '1' },
        skipReason: 'Pydantic v1 does not support Python 3.14.',
      },
      {
        name: 'Go 1.22.12 × v1',
        specPath: 'test/e2e/m5-go-conformance.e2e.spec.ts',
        environment: { STAINLEX_MATRIX_GO: '1.22.12', STAINLEX_MATRIX_GO_SURFACE: 'v1' },
        skipReason: '',
      },
      {
        name: 'Go 1.22.12 × v2',
        specPath: 'test/e2e/m5-go-conformance.e2e.spec.ts',
        environment: { STAINLEX_MATRIX_GO: '1.22.12', STAINLEX_MATRIX_GO_SURFACE: 'v2' },
        skipReason: '',
      },
      {
        name: 'Go 1.27.3 × v1',
        specPath: 'test/e2e/m5-go-conformance.e2e.spec.ts',
        environment: { STAINLEX_MATRIX_GO: '1.27.3', STAINLEX_MATRIX_GO_SURFACE: 'v1' },
        skipReason: '',
      },
      {
        name: 'Go 1.27.3 × v2',
        specPath: 'test/e2e/m5-go-conformance.e2e.spec.ts',
        environment: { STAINLEX_MATRIX_GO: '1.27.3', STAINLEX_MATRIX_GO_SURFACE: 'v2' },
        skipReason: '',
      },
    ]);
  });

  it.each(['3.9', '3.14'])(
    'fails a Python %s cell uv cannot find with Toolchain/NotFound and its install hint',
    (version) => {
      expect(findLegProblem(requireLeg(`Python ${version} × Pydantic v2`), bareProbes())).toBe(
        `Toolchain/NotFound: Python ${version} was not found. Run \`pnpm seed:python\` once, online, to install it.`,
      );
    },
  );

  it('fails a Python cell with the uv Toolchain/NotFound when uv itself is missing', () => {
    const probes = bareProbes({
      resolve: () => {
        throw new ToolchainNotFoundException({
          tool: 'uv',
          executableNames: ['uv'],
          environmentVariable: 'STAINLEX_TOOLCHAIN_UV',
          installHint: 'Install uv from https://astral.sh/uv.',
        });
      },
    });

    expect(findLegProblem(requireLeg('Python 3.9 × Pydantic v2'), probes)).toBe(
      'Toolchain/NotFound: uv was not found. Set STAINLEX_TOOLCHAIN_UV to its executable or put it on PATH. Install uv from https://astral.sh/uv.',
    );
  });

  it('finds a Go version that is the go on PATH, or whose toolchain module is seeded, and otherwise names both ways to get it', () => {
    const directiveLeg = requireLeg('Go 1.22.12 × v1');

    expect(findLegProblem(requireLeg('Go 1.27.3 × v2'), bareProbes())).toBeNull();
    expect(
      findLegProblem(directiveLeg, bareProbes({ hasSeededGoToolchain: () => true })),
    ).toBeNull();
    expect(findLegProblem(directiveLeg, bareProbes())).toBe(
      'Toolchain/NotFound: Go 1.22.12 was not found. The go on PATH is go1.27.3, and the offline module cache holds no golang.org/toolchain module for 1.22.12. Put Go 1.22.12 on PATH (https://go.dev/dl), or seed its toolchain module with `pnpm seed:go` once.',
    );
  });

  it('reports every cell, runs only those whose interpreter is found, and fails the cells that are missing one', () => {
    const ran: string[] = [];
    const probes = bareProbes({
      findPython: (_uv, version) => (version === '3.14' ? '/python/3.14' : null),
    });

    const outcomes = runMatrix(matrixLegs, probes, (leg) => {
      ran.push(leg.name);
      return leg.toolchain === ToolchainKind.go;
    });

    expect(ran).toEqual(['Python 3.14 × Pydantic v2', 'Go 1.27.3 × v1', 'Go 1.27.3 × v2']);
    expect(outcomes.map(({ name, status }) => `${status} ${name}`)).toEqual([
      'fail Python 3.9 × Pydantic v2',
      'fail Python 3.9 × Pydantic v1',
      'fail Python 3.14 × Pydantic v2',
      'skip Python 3.14 × Pydantic v1',
      'fail Go 1.22.12 × v1',
      'fail Go 1.22.12 × v2',
      'pass Go 1.27.3 × v1',
      'pass Go 1.27.3 × v2',
    ]);
    expect(outcomes[0]?.detail).toContain('Python 3.9 was not found. Run `pnpm seed:python`');
    expect(outcomes[2]?.detail).toBe('');
  });
});
