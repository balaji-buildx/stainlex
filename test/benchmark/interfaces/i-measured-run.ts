/**
 * One measured run of a CLI command.
 */
export interface IMeasuredRun {
  /** The CLI's exit code, or `null` when it was killed or never started. */
  exitCode: number | null;
  /** The run's wall-clock time in milliseconds, from spawning the CLI to its exit. */
  wallMs: number;
  /** The CLI process's peak resident set size in kilobytes, as the process itself reported it. */
  maxRssKb: number;
  /** Everything the CLI wrote to stdout, which `--format json` makes one JSON document. */
  stdout: string;
  /** The end of what the CLI wrote to stderr and stdout, for a failure message. */
  output: string;
}
