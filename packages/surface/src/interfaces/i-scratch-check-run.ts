import type { IChildProcessOutcome } from '@stainlex/writer-kit';

/**
 * How a scratch check ended, after its directory was removed.
 */
export interface IScratchCheckRun {
  /** The absolute path the check ran in, which no longer exists. */
  readonly scratchDirectory: string;
  /** The absolute path the commands ran in, which no longer exists: the scratch directory, or the check-only config directory. */
  readonly commandDirectory: string;
  /** One outcome per command, in the order the commands ran. */
  readonly outcomes: readonly IChildProcessOutcome[];
}
