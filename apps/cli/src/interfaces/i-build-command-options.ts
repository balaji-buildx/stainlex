/**
 * The flags of `stainlex build`, as commander parses them (F42).
 */
export interface IBuildCommandOptions {
  /** `--skip-tests`: skip each SDK's test step after generation; the type-check still runs. */
  skipTests: boolean;
}
