import type { IDenoCacheLayout } from '../interfaces/i-deno-cache-layout.js';

/**
 * Where `stainlex monitor setup` puts Deno and its script-library cache, under the cache directory (R2).
 *
 * @remarks
 * One copy of the names, read by setup (which writes) and by core's toolchain and environment services (which find
 * what setup wrote), so the two cannot drift. Deno's executable is
 * `<cache>/<toolDirectory>/<denoPins.version>/<platform>-<arch>/<executableName>[.exe]` and its cache is
 * `<cache>/<denoDirectory>`. Core depends on this package, so the names live here and never the other way round.
 */
export const denoCacheLayout: IDenoCacheLayout = {
  toolDirectory: 'deno',
  denoDirectory: 'deno-dir',
  executableName: 'deno',
};
