/**
 * One target the build wrote: its lint and test steps passed and its files replaced its output
 * path.
 */
export interface IWrittenTarget {
  /** The target name, for example `typescript`. */
  target: string;
  /** The directory it was written to, absolute and POSIX. */
  outputPath: string;
  /** How many files the output path now holds. */
  fileCount: number;
}
