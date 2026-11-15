/**
 * How a cherry-pick onto a branch ended: the commit it landed as, or the files it could not merge.
 */
export interface ICherryPickOutcome {
  /** The new commit on the branch, or `null` when the pick conflicted and the branch did not move. */
  readonly commit: string | null;
  /**
   * The repo-relative paths git left unmerged, sorted, for the next step of the merge chain (the
   * AST merge, then the conflict PR). Empty when the pick landed.
   */
  readonly conflictingPaths: readonly string[];
  /**
   * The repo-relative paths git left unmerged that the resolver settled, sorted, so the custom-code
   * invariant exempts them (task 559). Empty when git merged the pick alone, or when it conflicted.
   */
  readonly resolvedPaths: readonly string[];
}
