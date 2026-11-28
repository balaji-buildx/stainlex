/**
 * The flags of `stainlex build`, as commander parses them (F42).
 */
export interface IBuildCommandOptions {
  /** `--skip-tests`: skip each SDK's test step after generation; the type-check still runs. */
  skipTests: boolean;
  /**
   * `--integrate`: build each target in a scratch directory and commit it onto the `generated`
   * branch of the clone at its output path, instead of replacing the output path (F37).
   */
  integrate: boolean;
  /** `--push`: with `--integrate`, push `generated` to `origin` after each commit, fast-forward only. */
  push: boolean;
  /**
   * `--resume`: with `--integrate`, resume after the conflict review merges; a review still open
   * fails the run instead of pausing it (F37).
   */
  resume: boolean;
  /**
   * `--config-branch <name>`: with `--integrate`, build onto config branch `<name>`'s
   * `codegen/<name>`, `integrated/<name>` and `<name>` instead of `generated` and the integrated
   * branch (F37 branch table, 569-W); absent for the integrated branch.
   */
  configBranch?: string;
}
