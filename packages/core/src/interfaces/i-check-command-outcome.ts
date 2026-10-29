/**
 * How one check command ended.
 */
export interface ICheckCommandOutcome {
  /** Whether it exited with code 0. */
  succeeded: boolean;
  /** How it ended in words, for example `exited with code 2`. */
  summary: string;
  /** The last part of its stdout and stderr, in the order they arrived. */
  outputTail: string;
}
