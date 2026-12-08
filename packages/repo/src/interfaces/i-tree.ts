/**
 * The part of a parse tree's root node the AST merge reads. web-tree-sitter's `Node` has this
 * shape, so its `Tree` is an {@link ITree} as it is.
 */
export interface ITreeRoot {
  /** Whether the parse holds an `ERROR` or a missing node anywhere. */
  readonly hasError: boolean;
}

/**
 * A source file parsed by a merge grammar (F37, the AST merge). A grammar reads its own tree
 * further; the merge reads only whether the parse failed.
 */
export interface ITree {
  /** The tree's root node. */
  readonly rootNode: ITreeRoot;
}
