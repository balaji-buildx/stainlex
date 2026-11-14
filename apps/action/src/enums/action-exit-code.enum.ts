/**
 * The action's exit codes: the CLI's numbers (F42), so a job reads either the same way.
 */
export enum ActionExitCode {
  /** The run succeeded. */
  success = 0,
  /** A diagnostic at or above `fail_on`, or a failed step. */
  failed = 1,
  /** Invalid usage: a bad input value, or a mode that has not landed yet. */
  usage = 2,
  /** An internal fault in stainlex itself, never a problem with the workflow. */
  internal = 3,
}
