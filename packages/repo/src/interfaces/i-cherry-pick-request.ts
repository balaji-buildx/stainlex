import type { IConflictResolver } from './i-conflict-resolver.js';
import type { IGitTrailer } from './i-git-trailer.js';
import type { IPickVetter } from './i-pick-vetter.js';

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
  /**
   * Vets the committed pick before the branch moves to it (F37 post-merge vetting); `null` lands
   * every pick git or the resolver merged.
   */
  readonly vetter: IPickVetter | null;
}
