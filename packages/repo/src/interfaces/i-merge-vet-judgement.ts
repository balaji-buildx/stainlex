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
}
