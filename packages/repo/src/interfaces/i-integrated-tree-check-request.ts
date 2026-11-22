/**
 * One tree to type-check after a merge (F37 post-merge vetting).
 */
export interface IIntegratedTreeCheckRequest {
  /** The target the tree holds, for example `typescript`. */
  readonly target: string;
  /** A directory holding the tree's files, outside the user's checkout; only read. */
  readonly treeDirectory: string;
}
