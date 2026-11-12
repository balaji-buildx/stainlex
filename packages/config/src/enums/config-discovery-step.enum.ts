/**
 * The way discovery found the config file, in precedence order (F2). The value completes
 * `Config/DiscoveryStep`'s sentence.
 *
 * @remarks
 * Only the config file has steps; specs and output paths are resolved without Notes. A step is
 * reported only under `--verbose`, so `--fail-on note` can still pass.
 */
export enum ConfigDiscoveryStep {
  configFlag = '--config',
  workspaceStainlessConfig = "the workspace file's stainless_config",
  currentDirectoryFallback = 'the current-directory fallback',
  currentDirectoryStainlexYml = 'the current-directory stainlex.yml',
  currentDirectoryStainlessYml = 'the current-directory stainless.yml',
  currentDirectoryPerProjectConfig = 'the current-directory *.stainless.yml',
}
