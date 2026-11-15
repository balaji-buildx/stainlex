/**
 * A file a cherry-pick left unmerged, as its three versions from the index (F37's merge chain): what
 * the AST merge settles.
 */
export interface IConflictedFile {
  /** The repo-relative path. */
  readonly path: string;
  /** The file mode both sides give it, for example `100644`; the merged file keeps it. */
  readonly mode: string;
  /** Stage 1: the file on the picked commit's parent, the previous generated commit. */
  readonly base: string;
  /** Stage 2: the file on the branch receiving the pick, with the custom code. */
  readonly ours: string;
  /** Stage 3: the file on the picked commit, the new generated commit. */
  readonly theirs: string;
}
