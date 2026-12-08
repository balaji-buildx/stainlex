import type { RevertStatus } from '../enums/revert-status.enum.js';

/**
 * What `GitRepositoryService.revertCommit` did.
 */
export interface IRevertOutcome {
  /** Whether it committed, conflicted, or found nothing to revert. */
  readonly status: RevertStatus;
  /** The revert commit, now the branch's tip; `null` unless the status is `reverted`. */
  readonly commit: string | null;
}
