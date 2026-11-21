import type { ICheckCommandOutcome } from './i-check-command-outcome.js';

/**
 * How one check command a caller chose ended (`CheckCommandRunnerService.runCommand`): the usual
 * outcome, whose excerpt is cut for display, and everything the command printed.
 */
export interface IFullCheckCommandOutcome extends ICheckCommandOutcome {
  /**
   * Its stdout and stderr in the order they arrived, LF only: all of it, unless it printed more
   * than the runner's full-capture limit, which then keeps its end.
   */
  output: string;
}
