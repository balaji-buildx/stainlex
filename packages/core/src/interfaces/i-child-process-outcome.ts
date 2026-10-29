/**
 * How a child process ended, and everything it printed.
 */
export interface IChildProcessOutcome {
  /** Its exit code, or `null` when it was killed by a signal or never started. */
  exitCode: number | null;
  /** The signal that killed it, or `null`. */
  signal: string | null;
  /** Whether it ran past its time limit and was killed, with every process it started. */
  timedOut: boolean;
  /** Why it could not be started at all, or `null` when it started. */
  spawnError: string | null;
  /** Everything it wrote to stdout. */
  stdout: string;
  /** Everything it wrote to stderr. */
  stderr: string;
  /** Its stdout and stderr together, in the order they arrived. */
  output: string;
}
