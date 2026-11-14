/**
 * One file the cherry-pick left in conflict, in its three versions, for the AST merge (F37).
 */
export interface IAstMergeRequest {
  /** The file's path in the repository, as `Repo/SemanticMergeApplied` names it. */
  readonly path: string;
  /** The output kind (for example `typescript`) the file belongs to. */
  readonly target: string;
  /** The file on the previous generated commit. */
  readonly base: string;
  /** The file on the integrated branch, with its custom code. */
  readonly ours: string;
  /** The file on the new generated commit. */
  readonly theirs: string;
}
