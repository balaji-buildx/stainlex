/** What `stainlex monitor setup` asks the setup service to do (R2, R-21). */
export interface IDenoSetupRequest {
  /** The Node `process.platform` to set Deno up for, such as `linux`. */
  readonly platform: string;
  /** The Node `process.arch` to set Deno up for, such as `x64`. */
  readonly arch: string;
  /** The stainlex cache directory (core's `EnvService.resolveCacheDirectory`), absolute. */
  readonly cacheDirectory: string;
  /** The release URL to download the pinned zip from, without a trailing slash: the pinned one unless overridden. */
  readonly releaseUrl: string;
  /** The registry `deno cache` fetches the script libraries from (`NPM_CONFIG_REGISTRY`), or `null` for npm's. */
  readonly npmRegistry: string | null;
  /**
   * Whether only the binary is set up, with no `deno cache`: for a foreign platform, whose binary cannot run here
   * (`monitor setup --platform`, R-21).
   */
  readonly isBinaryOnly: boolean;
}
