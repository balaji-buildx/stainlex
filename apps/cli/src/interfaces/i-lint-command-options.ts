/**
 * The flags of `stainlex lint`, as commander parses them (F42).
 */
export interface ILintCommandOptions {
  /** `--watch`: lint again after every settled change to the files the last run read. */
  watch: boolean;
  /**
   * `--fix`: apply the machine-applicable patches to the config file (never a spec file), then
   * lint again and report what remains. With `--watch`, every run does so.
   */
  fix: boolean;
}
