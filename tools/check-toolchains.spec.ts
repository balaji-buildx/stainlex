import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { ToolchainKind } from '@stainlex/writer-kit';
import { afterEach, describe, expect, it, vi } from 'vitest';

import {
  createMachineProbes,
  describeMissingPython,
  findMissingToolchains,
} from './check-toolchains.mjs';
import type { IToolchainProbes } from './interfaces/toolchain-check.interface.ts';
import { PYTHON_VERSION } from './seed-python-wheelhouse.mjs';

/**
 * Probes of a machine with every toolchain and Python installed, which a case then takes from.
 *
 * @param overrides - the probes the case changes.
 * @returns the probes.
 */
function installedProbes(overrides: Partial<IToolchainProbes> = {}): IToolchainProbes {
  return {
    resolve: (kind) => `/bin/${kind}`,
    findPython: (_uv, version) => `/python/${version}`,
    readGoVersion: () => 'go1.27.3',
    hasSeededGoToolchain: () => false,
    ...overrides,
  };
}

describe('the toolchain step of pnpm check (D103 item 10)', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('with an empty PATH and no override, names each of uv, Python and Go with Toolchain/NotFound and its install hint', () => {
    const emptyDirectory = mkdtempSync(join(tmpdir(), 'stainlex-empty-path-'));
    try {
      vi.stubEnv('PATH', emptyDirectory);
      for (const variable of [
        'STAINLEX_TOOLCHAIN_UV',
        'STAINLEX_TOOLCHAIN_PYTHON',
        'STAINLEX_TOOLCHAIN_GO',
      ]) {
        vi.stubEnv(variable, '');
      }

      const problems = findMissingToolchains(createMachineProbes());

      expect(problems).toEqual([
        'Toolchain/NotFound: uv was not found. Set STAINLEX_TOOLCHAIN_UV to its executable or put it on PATH. Install uv from https://astral.sh/uv.',
        'Toolchain/NotFound: Python was not found. Set STAINLEX_TOOLCHAIN_PYTHON to its executable or put it on PATH. Install it with `uv python install`.',
        'Toolchain/NotFound: Go was not found. Set STAINLEX_TOOLCHAIN_GO to its executable or put it on PATH. Install Go from https://go.dev/dl.',
      ]);
    } finally {
      rmSync(emptyDirectory, { recursive: true, force: true });
    }
  });

  it("names the skeleton's Python version, with uv's install hint, when uv cannot find it", () => {
    const problems = findMissingToolchains(installedProbes({ findPython: () => null }));

    expect(problems).toEqual([
      `Toolchain/NotFound: Python ${PYTHON_VERSION} was not found. Install it with \`uv python install ${PYTHON_VERSION}\`.`,
    ]);
    expect(describeMissingPython('3.9')).toBe(
      'Toolchain/NotFound: Python 3.9 was not found. Install it with `uv python install 3.9`.',
    );
  });

  it('reports nothing when every toolchain is there', () => {
    expect(findMissingToolchains(installedProbes())).toEqual([]);
  });

  it('throws a resolution failure that is not a missing toolchain, rather than reporting it as one', () => {
    const fault = new TypeError('wiring fault');

    expect(() =>
      findMissingToolchains(
        installedProbes({
          resolve: (kind) => {
            if (kind === ToolchainKind.go) {
              throw fault;
            }
            return `/bin/${kind}`;
          },
        }),
      ),
    ).toThrow(fault);
  });
});
