// The uv environment that pins every Python install to the seeded interpreters. It has no side
// effects on import, so `@stainlex/target-python`'s conformance driver imports it as well as the seed
// (`tools/seed-python-wheelhouse.mjs`), and a bundle that inlines it runs nothing.

import { join } from 'node:path';

/** The repo-local `UV_PYTHON_INSTALL_DIR`, relative to the repository root. */
export const interpreterCache = '.cache/uv-python';

/**
 * The variables that make uv use only the seeded interpreters: the repo-local install directory, and
 * the managed-only preference, so a Python on `PATH` or in uv's user directory is never picked.
 *
 * @param {string} repositoryRoot - the stainlex checkout.
 * @returns {import('./python-environment.d.mts').IPythonEnvironment} the variables.
 */
export function resolvePythonEnvironment(repositoryRoot) {
  return {
    UV_PYTHON_INSTALL_DIR: join(repositoryRoot, interpreterCache),
    UV_PYTHON_PREFERENCE: 'only-managed',
  };
}
