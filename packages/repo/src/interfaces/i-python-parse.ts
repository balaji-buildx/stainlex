import type { IMergeDeclaration } from './i-merge-declaration.js';
import type { ITree, ITreeRoot } from './i-tree.js';

/**
 * A Python file as the Python merge grammar parsed it (F37, the AST merge): whether the parse failed,
 * and the declarations it lists.
 *
 * @remarks
 * The declarations are read while the web-tree-sitter tree is alive, and the tree is then deleted,
 * so a merge of many conflicted files does not grow the WASM heap.
 */
export interface IPythonParse extends ITree {
  /** Reports whether the parse holds an `ERROR` or a missing node, or gave no tree at all. */
  readonly rootNode: ITreeRoot;
  /** The declarations, empty when the parse failed. */
  readonly declarations: readonly IMergeDeclaration[];
}
