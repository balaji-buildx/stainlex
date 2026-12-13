import type { IDenoLibrary } from './i-deno-library.js';
import type { IDenoLock } from './i-deno-lock.js';
import type { IDenoPlatform } from './i-deno-platform.js';

/**
 * The pinned Deno release, the four vendored script libraries and the full `deno.lock` of their closure (R2,
 * R-18): the single source `stainlex monitor setup`, `tools/seed-deno.mjs` and the daemon image read.
 */
export interface IDenoPins {
  /** The Deno version, such as `2.9.8`. */
  readonly version: string;
  /** The release's download URL, without a trailing slash. */
  readonly releaseUrl: string;
  /** One zip per supported platform. */
  readonly platforms: readonly IDenoPlatform[];
  /** The libraries cached into `DENO_DIR`. */
  readonly libraries: readonly IDenoLibrary[];
  /** The `deno.lock` the libraries are cached against with `--frozen`, from one real `deno cache` run. */
  readonly lock: IDenoLock;
}
