import type { IMergeVetFailure } from './i-merge-vet-failure.js';
import type { IMergeVetLanding } from './i-merge-vet-landing.js';

/**
 * Post-merge vetting's decision about one merged tree, and the check behind it (F37, 570-V): a
 * failure, which carries its reason, or a landing.
 */
export type IMergeVetJudgement = IMergeVetFailure | IMergeVetLanding;
