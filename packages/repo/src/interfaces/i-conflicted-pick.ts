import type { IConflictedFile } from './i-conflicted-file.js';

/**
 * Every file one cherry-pick left unmerged, and the checkout it conflicted in (F37's merge chain):
 * what a resolver settles, all or none.
 */
export interface IConflictedPick {
  /**
   * The scratch worktree the pick conflicted in, removed once the pick ends. A merge that needs the
   * package's other files, such as the Go batch merge (task 563), reads them here.
   */
  readonly checkoutDirectory: string;
  /** The unmerged files, each in its three versions, in path order. */
  readonly files: readonly IConflictedFile[];
}
