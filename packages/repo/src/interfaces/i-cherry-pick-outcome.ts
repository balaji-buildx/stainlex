import type { IDiagnostic } from '@stainlex/diagnostics';

/**
 * How a cherry-pick onto a branch ended: the commit it landed as, or the files it could not merge.
 */
export interface ICherryPickOutcome {
  /**
   * The new commit on the branch, or `null` when the pick conflicted or the vetter refused it, and
   * the branch did not move.
   */
  readonly commit: string | null;
  /**
   * The repo-relative paths git left unmerged, sorted, for the next step of the merge chain (the
   * AST merge, then the conflict PR); for a pick the vetter refused, the files its check flagged. Empty
   * when the pick landed.
   */
  readonly conflictingPaths: readonly string[];
  /**
   * The repo-relative paths git left unmerged that the resolver settled, sorted, so the custom-code
   * invariant exempts them (task 559). Empty when git merged the pick alone, or when it conflicted.
   */
  readonly resolvedPaths: readonly string[];
  /**
   * The resolver's `Repo/SemanticMergeApplied` notes for the settled paths, for the caller to
   * record now that the pick has landed. Empty unless the resolver settled the pick.
   */
  readonly notes: readonly IDiagnostic[];
  /**
   * Whether the pick merged but its vetter refused it (F37 post-merge vetting), so `conflictingPaths`
   * are the files its type check flagged, not unmerged files.
   */
  readonly isVetRefused: boolean;
}
