/**
 * The bounds on each command a baseline check runs.
 */
export interface IBaselineCheckLimits {
  /** How long one command may run before it is killed. */
  readonly timeoutMs: number;
  /** The most characters kept of one command's output, from the end. */
  readonly outputLimitChars: number;
}
