import type { IMergeDeclaration } from './i-merge-declaration.js';
import type { ITree } from './i-tree.js';

/**
 * A source file as a tree-sitter merge grammar keeps it after parsing (F37, the AST merge): whether
 * the parse failed, and the declarations read from it.
 *
 * @remarks
 * The declarations are read while the web-tree-sitter tree is alive, and the tree is then deleted,
 * because the merge port has no way to release one and each conflicted file is parsed four times.
 */
export interface IDeclarationParse extends ITree {
  /** The declarations, empty when the parse failed. */
  readonly declarations: readonly IMergeDeclaration[];
}
