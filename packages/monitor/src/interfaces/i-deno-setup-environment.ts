/**
 * What `stainlex monitor setup` reads from the environment, resolved once by core's `EnvService` (R2, D-7): the
 * single source the script sandbox shares, so setup writes where scripts read.
 */
export interface IDenoSetupEnvironment {
  /** The stainlex cache directory (`EnvService.resolveCacheDirectory`), absolute; Deno goes under it. */
  readonly cacheDirectory: string;
  /** The `DENO_DIR` the script libraries are cached into (`EnvService.resolveDenoDirectory`), absolute. */
  readonly denoDirectory: string;
  /** The release URL to download the pinned zip from, without a trailing slash (`STAINLEX_DENO_RELEASE_URL`). */
  readonly releaseUrl: string;
  /** The registry `deno cache` fetches the libraries from (`NPM_CONFIG_REGISTRY`), or `null` for npm's own. */
  readonly npmRegistry: string | null;
}
