import { join } from 'node:path';

import { defaultConformanceDirectories, type IConformanceDirectories } from '@stainlex/core';

/**
 * The directories `stainlex conformance` reads and writes: the conformance package's own scenarios
 * and fixtures, with the SDKs built from them under the cache directory (release 0.1, D-6).
 *
 * @param cacheDirectory - stainlex's cache directory, from `EnvService.resolveCacheDirectory()`.
 * @returns the package's scenarios and fixtures directories, and `<cache>/conformance/.fixtures` for
 *   the built fixtures.
 * @remarks
 * The package may sit in a read-only global `node_modules`, so the CLI never builds under it. The
 * built fixtures stay in one place between runs, so a second run reuses them as the package's
 * shared `.fixtures/` did (D78). In-process callers that pass no directories keep the package's own.
 */
export function toCacheConformanceDirectories(cacheDirectory: string): IConformanceDirectories {
  return {
    ...defaultConformanceDirectories,
    builtFixturesDirectory: join(cacheDirectory, 'conformance', '.fixtures'),
  };
}
