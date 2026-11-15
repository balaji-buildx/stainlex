// The uv environment that pins every Python install to the seeded interpreters, read from
// `tools/seeds/python-environment.json`: the one source of the variables. The seed
// (`tools/seed-python-wheelhouse.mjs`) reads it through this module; `@stainlex/target-python`'s
// conformance driver, which may import nothing outside its package, reads the same file at run time.

import { readFileSync } from 'node:fs';
import { join } from 'node:path';

/**
 * The variables, as the seed file holds them: `repositoryPaths` are relative to the repository root,
 * `values` are taken as they are.
 *
 * @type {import('../interfaces/seed-plan.interface.ts').IPythonEnvironmentFile}
 */
const environmentFile = JSON.parse(
  readFileSync(new URL('../seeds/python-environment.json', import.meta.url), 'utf8'),
);

/** The repo-local `UV_PYTHON_INSTALL_DIR`, relative to the repository root. */
export const interpreterCache = environmentFile.repositoryPaths.UV_PYTHON_INSTALL_DIR;

/**
 * The variables that make uv use only the seeded interpreters: the repo-local install directory, and
 * the managed-only preference, so a Python on `PATH` or in uv's user directory is never picked.
 *
 * @param {string} repositoryRoot - the stainlex checkout.
 * @returns {import('../interfaces/seed-plan.interface.ts').ISeedEnvironment} the variables.
 */
export function resolvePythonEnvironment(repositoryRoot) {
  return {
    ...Object.fromEntries(
      Object.entries(environmentFile.repositoryPaths).map(([name, path]) => [
        name,
        join(repositoryRoot, path),
      ]),
    ),
    ...environmentFile.values,
  };
}
