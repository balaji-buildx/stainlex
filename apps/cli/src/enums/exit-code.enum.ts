/**
 * The CLI's exit codes (F42).
 */
export enum ExitCode {
  /** The run succeeded. */
  success = 0,
  /** A diagnostic at or above `--fail-on`, a Fatal, or a failed build, format, lint or test step. */
  failed = 1,
  /** Invalid usage: an unknown command or flag, a bad flag value, or a missing input. */
  usage = 2,
  /** An internal fault in stainlex itself, never a problem with the user's input. */
  internal = 3,
  /** Interrupted by SIGINT (Ctrl+C): the shell convention, 128 + 2. */
  interrupted = 130,
  /** Terminated by SIGTERM: the shell convention, 128 + 15. */
  terminated = 143,
}
