import { mkdirSync, rmSync } from 'node:fs';
import { delimiter, dirname } from 'node:path';

import { EnvService } from '@stainlex/core';
import { vi } from 'vitest';

import { planPyrightSeed } from '../../tools/seed-pyright.mjs';
import { createCheckerVenv } from '../e2e/python-typecheck-support.js';
import { repositoryRoot } from './parity-run-support.js';

/**
 * Points `STAINLEX_TOOLCHAIN_PYRIGHT` at the seeded pyright (`pnpm seed:pyright`) unless the caller
 * set its own: a Python adoption reads the surface, and each Python build vets merges, with pyright.
 */
export function stubSeededPyright(): void {
  if (new EnvService().resolveProcessEnvironment().STAINLEX_TOOLCHAIN_PYRIGHT === undefined) {
    vi.stubEnv('STAINLEX_TOOLCHAIN_PYRIGHT', planPyrightSeed(repositoryRoot).entryPath);
  }
}

/**
 * Puts an offline venv of the seeded wheelhouse first on `PATH`, so pyright and pytest resolve the
 * SDK's dependencies through it (pyright reads the `python` on `PATH`), as the vet's
 * `Repo/MergeVetEnvironment` fix asks. Without it pyright on this machine cannot resolve `pytest`,
 * `respx`, `nox` or `httpx_aiohttp`, and the errors that follow from them in a regeneration's new
 * tests are counted as merge-induced (observed on lumaai, 2026-12-06).
 *
 * @param directory - the venv's scratch directory, recreated.
 * @param pythonMinor - the venv's Python minor; `null` puts no venv on `PATH`.
 */
export async function stubCheckerVenv(
  directory: string,
  pythonMinor: string | null,
): Promise<void> {
  if (pythonMinor === null) {
    return;
  }
  rmSync(directory, { recursive: true, force: true });
  mkdirSync(directory, { recursive: true });
  const python = await createCheckerVenv(directory, pythonMinor);
  const path = new EnvService().resolveProcessEnvironment().PATH ?? '';
  vi.stubEnv('PATH', `${dirname(python)}${delimiter}${path}`);
}
