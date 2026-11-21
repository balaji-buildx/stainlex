import type { IReviewRequest } from '@stainlex/repo';

/**
 * A rollback after `--push` (M7 design appendix §C): what was pushed and what was proposed.
 */
export interface IAdoptionRollback {
  /** The revert commit on `generated`: tree G0, only parent G1, pushed as a fast-forward. */
  generatedRevert: string;
  /** The revert of N1 on the revert branch, from the integrated tip; `null` before the merge. */
  integratedRevert: string | null;
  /** The adoption PR, closed; `null` when it was merged or no open one was found. */
  closedRequest: IReviewRequest | null;
  /** The revert PR into the integrated branch; `null` before the merge, or once it has finished. */
  revertRequest: IReviewRequest | null;
  /**
   * Whether N1's revert had already landed on the integrated branch, so this run made no revert
   * there and proposed nothing: a re-run after the rollback finished.
   */
  isFinished: boolean;
}
