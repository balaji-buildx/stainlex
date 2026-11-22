// The Go environment of every offline build, read from `tools/seeds/go-environment.json`: the one
// source of the variables. The seed (`tools/seed-go-modules.mjs`) reads it through this module;
// `@stainlex/target-go`'s conformance driver, which may import nothing outside its package, reads the
// same file at run time. `GOTOOLCHAIN` is not in it: a build sets its own (`local` by default).

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

/**
 * The variables, as the seed file holds them: `repositoryPaths` are relative to the repository root,
 * `moduleCacheFileUrls` are relative to `GOMODCACHE` and given as `file://` URLs, and `values` are
 * taken as they are.
 *
 * @type {import('../interfaces/seed-plan.interface.ts').IGoEnvironmentFile}
 */
const environmentFile = JSON.parse(
  readFileSync(new URL('../seeds/go-environment.json', import.meta.url), 'utf8'),
);

/** The repo-local `GOMODCACHE`, relative to the repository root. */
export const moduleCache = environmentFile.repositoryPaths.GOMODCACHE;

/**
 * The variables that make a Go build read only the seeded modules: the repo-local module cache, the
 * file proxy inside it, no checksum database, `-mod=mod` and no workspace file.
 *
 * @param {string} repositoryRoot - the stainlex checkout.
 * @returns {import('../interfaces/seed-plan.interface.ts').ISeedEnvironment} the variables.
 */
export function resolveGoEnvironment(repositoryRoot) {
  return {
    ...Object.fromEntries(
      Object.entries(environmentFile.repositoryPaths).map(([name, path]) => [
        name,
        join(repositoryRoot, path),
      ]),
    ),
    ...Object.fromEntries(
      Object.entries(environmentFile.moduleCacheFileUrls).map(([name, path]) => [
        name,
        pathToFileURL(join(repositoryRoot, moduleCache, path)).href,
      ]),
    ),
    ...environmentFile.values,
  };
}
