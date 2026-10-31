/**
 * The way discovery found the config file, in precedence order (F2). The value completes
 * `Config/DiscoveryStep`'s sentence.
 */
export enum ConfigDiscoveryStep {
  configFlag = '--config',
  workspaceStainlessConfig = "the workspace file's stainless_config",
  currentDirectoryFallback = 'the current-directory fallback',
}
