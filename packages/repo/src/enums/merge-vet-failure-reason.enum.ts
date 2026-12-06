/**
 * Why post-merge vetting found a failing merged tree to be the merge's (F37, G2 round 2), so
 * `Repo/MergeVetFailed` says what was actually checked.
 */
export enum MergeVetFailureReason {
  /** The tree before it passes or is empty, and the generated tree alone passes. */
  generatedCodePasses = 'generatedCodePasses',
  /** The tree before it passes or is empty; the generated tree fails too, but lacks a flagged custom file. */
  customFilesBroken = 'customFilesBroken',
  /** The tree before it fails too, and the merged tree prints errors it does not. */
  newErrors = 'newErrors',
  /** The tree before it fails too; no error line was read, and the merged check flags new files. */
  newlyFlaggedFiles = 'newlyFlaggedFiles',
  /** The tree before it fails too, and no error at all could be read from the merged check. */
  unreadOutput = 'unreadOutput',
}
