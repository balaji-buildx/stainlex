import type { MergeVetVerdict } from '../enums/merge-vet-verdict.enum.js';
import type { IIntegratedTreeCheckOutcome } from './i-integrated-tree-check-outcome.js';

/**
 * Post-merge vetting's judgement of a merged tree that lands: it passes, or it lands unvetted
 * (`alreadyFailing`, `inconclusive`) and is logged for the run's Warning (F37, 570-V).
 */
export interface IMergeVetLanding {
  /** What was decided. */
  readonly verdict: Exclude<MergeVetVerdict, MergeVetVerdict.failed>;
  /** The merged tree's check: its command, output and the files it flagged. */
  readonly merged: IIntegratedTreeCheckOutcome;
}
