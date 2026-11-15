import type { IConflictedPick } from './i-conflicted-pick.js';

/**
 * Settles the files a cherry-pick left unmerged, all or none (F37's merge chain, step 3).
 */
export interface IConflictResolver {
  /**
   * Tells whether a path could be settled at all, before its versions are read.
   *
   * @param path - the repo-relative path.
   * @returns whether a grammar covers it.
   */
  canResolve(path: string): boolean;

  /**
   * Settles every file. The notes a resolution raises (`Repo/SemanticMergeApplied`) are recorded
   * only when every file is settled.
   *
   * @param pick - the unmerged files, each in its three versions, and the checkout they are in.
   * @returns each file's merged text by path; or `null` when any file stays unresolved, so the
   *   whole pick goes to the conflict review.
   */
  resolve(pick: IConflictedPick): Promise<ReadonlyMap<string, string> | null>;
}
