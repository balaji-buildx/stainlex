/**
 * How a child process ended, and the end of what it printed.
 */
export interface IChildProcessOutcome {
  /** Its exit code, or `null` when it was killed by a signal or never started. */
  exitCode: number | null;
  /** The signal that killed it, or `null`. */
  signal: string | null;
  /** Whether it ran past its time limit and was killed, with every process it started. */
  timedOut: boolean;
  /** Why it was not started or could not start, or `null` when it started. */
  spawnError: string | null;
  /** The last `outputLimitChars` characters it wrote to stdout. */
  stdout: string;
  /** The last `outputLimitChars` characters it wrote to stderr. */
  stderr: string;
  /** The last `outputLimitChars` characters of stdout and stderr together, in arrival order. */
  output: string;
  /** The first `outputLimitChars` characters of stdout and stderr together, in arrival order. */
  outputHead: string;
  /** How many characters it wrote to stdout and stderr together, whatever the limit kept. */
  outputChars: number;
  /** Whether `output` lost its start to the limit: the child wrote more than it holds. */
  isOutputCut: boolean;
}
