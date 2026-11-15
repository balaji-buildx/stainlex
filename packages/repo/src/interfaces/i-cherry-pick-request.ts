import type { IConflictResolver } from './i-conflict-resolver.js';
import type { IGitTrailer } from './i-git-trailer.js';

/**
 * One commit to cherry-pick onto a branch, and how a conflict it leaves may be settled.
 */
export interface ICherryPickRequest {
  /** The commit to pick, as a full hash. */
  readonly commit: string;
  /** Appended to the picked message's trailer block. */
  readonly trailer: IGitTrailer;
  /**
   * Settles the files git's 3-way merge leaves unmerged, all or none (the AST merge, F37's merge
   * chain); `null` leaves every conflict for review.
   */
  readonly resolver: IConflictResolver | null;
}
