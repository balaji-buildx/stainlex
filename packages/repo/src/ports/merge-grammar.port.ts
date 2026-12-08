import type { IMergeDeclaration } from '../interfaces/i-merge-declaration.js';
import type { ITree } from '../interfaces/i-tree.js';

/**
 * One language as the AST merge sees it (F37): a parser and the rule that splits a file into the
 * declarations the merge matches 3-way.
 *
 * @remarks
 * Each target's grammar is a web-tree-sitter WASM grammar (P3: no native build). Parsing is
 * synchronous: an adapter loads its WASM before it is handed to the merge.
 *
 * @typeParam TTree - the grammar's own tree, which it reads back in `listDeclarations`.
 */
export interface IMergeGrammar<TTree extends ITree = ITree> {
  /** The language's name, as `Repo/SemanticMergeApplied` names it, for example `TypeScript`. */
  readonly language: string;

  /**
   * Parses a source file.
   *
   * @param source - the file's text.
   * @returns the tree; a parse that fails holds an `ERROR` node rather than throwing. When the
   *   parser gives no tree at all (web-tree-sitter's `parse` may return `null`), the adapter returns
   *   one whose root reports an error, so the file is left for the conflict review.
   */
  parse(source: string): TTree;

  /**
   * Lists the file's top-level declarations and the members of its classes or structs.
   *
   * @param tree - a tree `parse` returned.
   * @returns the declarations, with spans indexing the string that was parsed. Members are listed
   *   alongside their container; the merge nests them by span.
   */
  listDeclarations(tree: TTree): IMergeDeclaration[];

  /**
   * Tells an import from any other declaration. Imports are a set: their order is not a change.
   *
   * @param declaration - one of the declarations `listDeclarations` returned.
   * @returns whether it imports.
   */
  isImport(declaration: IMergeDeclaration): boolean;
}
