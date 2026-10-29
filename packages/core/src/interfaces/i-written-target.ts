/**
 * One target the build wrote.
 */
export interface IWrittenTarget {
  /** The target name, for example `typescript`. */
  target: string;
  /** The directory it was written to, absolute and POSIX. */
  outputPath: string;
  /** How many files the output path now holds. */
  fileCount: number;
  /**
   * Whether its lint and test steps passed. A failed step is reported as a diagnostic and fails the
   * run whatever `--fail-on` says (F42 exit code `1`).
   */
  checksPassed: boolean;
}
