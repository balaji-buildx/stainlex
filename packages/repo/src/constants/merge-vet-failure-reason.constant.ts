import { MergeVetFailureReason } from '../enums/merge-vet-failure-reason.enum.js';

/**
 * What `Repo/MergeVetFailed` says after the check and the flagged files for each reason a merge
 * failed (G2 round 2): only what vetting actually checked, so it never claims that a tree it did not
 * check, or that fails, passes. Stainlex's own wording (M6b task 570-V).
 */
export const mergeVetFailureReasons: Readonly<Record<MergeVetFailureReason, string>> = {
  [MergeVetFailureReason.generatedCodePasses]:
    ', which the generated code alone passes and the code before it does not fail, so custom ' +
    'code no longer compiles against it',
  [MergeVetFailureReason.customFilesBroken]:
    ', among them custom files the generated code alone lacks (it fails without them too), so ' +
    'custom code no longer compiles against it',
  [MergeVetFailureReason.newErrors]:
    ', printing errors that the code before it, which fails too, does not print, so the merge ' +
    'introduced them',
  [MergeVetFailureReason.newlyFlaggedFiles]:
    ', flagging files that the code before it, which fails too, does not flag, so the merge ' +
    'introduced the failure',
  [MergeVetFailureReason.unreadOutput]:
    '; the code before it fails too, but an output with no readable error is never taken for ' +
    'that failure',
};
