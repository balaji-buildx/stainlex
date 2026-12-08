/**
 * A scratch `git worktree`, detached at a branch's tip, that a write to the branch is made in so the
 * user's own checkout is never read or written.
 */
export interface IScratchWorktree {
  /** The worktree's directory. */
  readonly directory: string;
  /** The branch's full ref, `refs/heads/<branch>`. */
  readonly branchRef: string;
  /** The branch's tip when the worktree was made: the commit it is detached at. */
  readonly tip: string;
  /** The environment that points `core.hooksPath` at an empty directory, so no user hook runs (ON-35). */
  readonly hooksOff: Readonly<Record<string, string>>;
}
