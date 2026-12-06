import type { MergeVetFailureReason } from '../enums/merge-vet-failure-reason.enum.js';
import type { MergeVetVerdict } from '../enums/merge-vet-verdict.enum.js';
import type { IIntegratedTreeCheckOutcome } from './i-integrated-tree-check-outcome.js';

/**
 * Post-merge vetting's `failed` judgement: the merged tree's failure is the merge's, and why, which
 * `Repo/MergeVetFailed` words (F37, G2 round 2). The reason is required, so the Warning never
 * states a case vetting did not check.
 */
export interface IMergeVetFailure {
  /** What was decided. */
  readonly verdict: MergeVetVerdict.failed;
  /** The merged tree's check: its command, output and the files it flagged. */
  readonly merged: IIntegratedTreeCheckOutcome;
  /** Why the failure is the merge's. */
  readonly failureReason: MergeVetFailureReason;
}
