import type { IReviewRequest } from '@stainlex/repo';

/**
 * What a rollback after `--push` reads from the remote and the forge before it commits anything.
 */
export interface IAdoptionRollbackState {
  /** The remote `generated`: G1, or this rollback's revert of it when an earlier run pushed it. */
  remoteGenerated: string;
  /** The remote integrated tip. */
  remoteIntegrated: string;
  /** The remote `stainlex/revert-adopt`, or `null` when the remote has none. */
  remoteRevertBranch: string | null;
  /** This adoption's PRs into the integrated branch, in every state: head `stainlex/adopt` at N1. */
  proposals: readonly IReviewRequest[];
}
