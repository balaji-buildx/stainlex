/**
 * What one target's `detect-breaking-changes` workflow and script need of its language (F41).
 */
export interface IBreakingChangeTarget {
  /**
   * The workflow steps, as indented YAML lines ending in a newline, that set the language up and
   * install the SDK's dependencies.
   */
  readonly setupSteps: string;
  /**
   * The git pathspecs the script restores from the baseline: the target's public-API tests, as the
   * baseline compile check reads them.
   */
  readonly restorePaths: readonly string[];
  /** The shell commands that compile the restored tests against the current SDK, run in order. */
  readonly checkCommands: readonly string[];
}
