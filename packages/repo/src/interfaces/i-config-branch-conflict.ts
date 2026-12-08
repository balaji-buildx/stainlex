import type { ConfigBranchStep } from '../enums/config-branch-step.enum.js';

/**
 * A conflict while building or merging a config branch, and exactly what moved before it (ON-61).
 */
export interface IConfigBranchConflict {
  /** The step that conflicted. */
  readonly step: ConfigBranchStep;
  /** The config branch `<B>`. */
  readonly configBranch: string;
  /** The branch that did not receive the conflicting commit: `integrated/<B>`, or the parent. */
  readonly destination: string;
  /** The `codegen/<B>` commit that conflicted, or `<B>`'s tip whose code was being copied. */
  readonly conflictingCommit: string;
  /**
   * The repo-relative paths, sorted: those git left unmerged, or, for a pick that merged but failed
   * post-merge vetting, the files the type check flagged.
   */
  readonly conflictingPaths: readonly string[];
  /** Whether the pick merged cleanly but failed post-merge vetting (569-W); `false` for a copy. */
  readonly isMergeVetFailure: boolean;
  /** The `codegen/<B>` commits that landed on `integrated/<B>` before the conflict, oldest first; empty for a copy. */
  readonly landedCommits: readonly string[];
  /** Whether `<B>` was created or fast-forwarded with those commits. */
  readonly isConfigBranchAdvanced: boolean;
  /** For a copy, the commit whose tree the copy diffs `<B>` against; `null` for a pick. */
  readonly copyBase: string | null;
}
