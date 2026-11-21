/**
 * What post-merge vetting decided about a merged tree (F37, M6b task 570-V, controller ruling of
 * 2026-11-21).
 */
export enum MergeVetVerdict {
  /** The merged tree passes the target's type check: it lands. */
  passed = 'passed',
  /**
   * The merged tree fails where the tree before it passes, and the failure is the merge's: the
   * generated tree alone passes, or a failing file is one the generated tree lacks (custom code).
   * It goes to review.
   */
  failed = 'failed',
  /** The tree before it already fails: the merge did not cause the failure. It lands. */
  alreadyFailing = 'alreadyFailing',
  /**
   * The merged tree fails only in generated files that fail in the generated tree alone too (the
   * machine lacks what the check needs): the merge cannot be vetted. It lands.
   */
  inconclusive = 'inconclusive',
}
