/**
 * How one check command ended.
 */
export interface ICheckCommandOutcome {
  /** Whether it exited with code 0. */
  succeeded: boolean;
  /** How it ended in words, for example `exited with code 2`. */
  summary: string;
  /**
   * Its stdout and stderr in the order they arrived: all of it when short, else its first lines, a
   * marker and its last lines, so the first and the last errors are both kept.
   */
  outputExcerpt: string;
}
