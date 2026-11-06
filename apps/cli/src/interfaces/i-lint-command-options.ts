/**
 * The flags of `stainlex lint`, as commander parses them (F42).
 */
export interface ILintCommandOptions {
  /** `--watch`: lint again after every settled change to the files the last run read. */
  watch: boolean;
}
