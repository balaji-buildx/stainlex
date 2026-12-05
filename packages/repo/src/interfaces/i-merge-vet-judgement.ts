import type { MergeVetFailureReason } from '../enums/merge-vet-failure-reason.enum.js';
import type { MergeVetVerdict } from '../enums/merge-vet-verdict.enum.js';
import type { IIntegratedTreeCheckOutcome } from './i-integrated-tree-check-outcome.js';

/**
 * Post-merge vetting's decision about one merged tree, and the check behind it (F37, 570-V).
 */
export interface IMergeVetJudgement {
  /** What was decided. */
  readonly verdict: MergeVetVerdict;
  /** The merged tree's check: its command, output and the files it flagged. */
  readonly merged: IIntegratedTreeCheckOutcome;
  /** Why a `failed` merge is the merge's, which `Repo/MergeVetFailed` words; `null` otherwise. */
  readonly failureReason: MergeVetFailureReason | null;
}
