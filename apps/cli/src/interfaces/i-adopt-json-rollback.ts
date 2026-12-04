import type { IAdoptJsonPullRequest } from './i-adopt-json-pull-request.js';

/**
 * What `adopt --rollback` reverted after a push, as the JSON report records it.
 */
export interface IAdoptJsonRollback {
  /** The commit on `generated` that restores G0's tree. */
  generatedRevert: string;
  /** The commit on `stainlex/revert-adopt` that undoes N1; `null` before the merge. */
  integratedRevert: string | null;
  /** The adoption PR closed; `null` after the merge, or when it was already closed. */
  closedPullRequest: IAdoptJsonPullRequest | null;
  /** The revert PR into the integrated branch; `null` before the merge. */
  revertPullRequest: IAdoptJsonPullRequest | null;
}
