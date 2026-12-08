import type { IConflictResolution } from './i-conflict-resolution.js';
import type { IConflictedPick } from './i-conflicted-pick.js';

/**
 * Settles the files a cherry-pick left unmerged, all or none (F37's merge chain, step 3).
 */
export interface IConflictResolver {
  /**
   * Tells whether a path could be settled at all, before its versions are read.
   *
   * @param path - the repo-relative path.
   * @returns whether a grammar, or, for a Go target, the Go merge for a `.go` file, covers it.
   */
  canResolve(path: string): boolean;

  /**
   * Settles every file. Nothing is recorded: the notes come back with the merged texts, for the
   * caller to record once the pick has landed.
   *
   * @param pick - the unmerged files, each in its three versions, and the checkout they are in.
   * @returns each file's merged text by path and the notes; or `null` when any file stays
   *   unresolved, so the whole pick goes to the conflict review.
   */
  resolve(pick: IConflictedPick): Promise<IConflictResolution | null>;
}
