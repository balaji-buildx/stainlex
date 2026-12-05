import { MergeVetFailureReason } from '../enums/merge-vet-failure-reason.enum.js';
import type { IIntegratedTreeCheckOutcome } from '../interfaces/i-integrated-tree-check-outcome.js';

/**
 * Compares a failing merged tree's check with its failing parent's (F37 post-merge vetting, G2,
 * controller ruling of 2026-12-05; stainlex's own rule): by errors as multisets, or, when the merged
 * output holds no error line, by whether it could be read and which files it flags.
 */
export class MergeVetComparisonService {
  /**
   * Tells why a failing merged tree whose output holds no error line is the merge's, if it is. Its
   * output is never taken for its parent's failure (a crash, an unreadable output); with only
   * unresolved-module errors, the files the check flagged stand in for the errors.
   *
   * @param merged - the merged tree's check, which fails and holds no error.
   * @param parentCheck - the parent's check, which fails.
   * @returns `unreadOutput`, `newlyFlaggedFiles`, or `null` when the parent flags every file too.
   */
  findUnreadFailure(
    merged: IIntegratedTreeCheckOutcome,
    parentCheck: IIntegratedTreeCheckOutcome,
  ): MergeVetFailureReason | null {
    if (merged.unresolvedModuleErrors.length === 0) {
      return MergeVetFailureReason.unreadOutput;
    }
    const isNewlyFlagged = merged.flaggedPaths.some(
      (path) => !parentCheck.flaggedPaths.includes(path),
    );
    return isNewlyFlagged ? MergeVetFailureReason.newlyFlaggedFiles : null;
  }

  /**
   * Lists the errors one check prints beyond another's, as multisets: an error printed twice where
   * the other prints it once is listed once.
   *
   * @param errors - the check's errors.
   * @param baseline - the other check's errors.
   * @returns the errors beyond the baseline's count, in their order.
   */
  listExcessErrors(errors: readonly string[], baseline: readonly string[]): string[] {
    const baselineCounts = new Map<string, number>();
    for (const error of baseline) {
      baselineCounts.set(error, (baselineCounts.get(error) ?? 0) + 1);
    }
    return errors.filter((error) => {
      const remaining = baselineCounts.get(error) ?? 0;
      baselineCounts.set(error, remaining - 1);
      return remaining <= 0;
    });
  }
}
