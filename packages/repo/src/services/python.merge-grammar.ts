import type { Node } from 'web-tree-sitter';

import type { IMergeDeclaration } from '../interfaces/i-merge-declaration.js';
import type { IMergeGrammarSource } from '../interfaces/i-merge-grammar-source.js';
import { PythonDeclarationService, pythonImportKind } from './python-declaration.service.js';
import { TreeSitterMergeGrammar } from './tree-sitter.merge-grammar.js';

/**
 * The Python merge grammar (F37, the AST merge, task 562): `tree-sitter-python`'s pinned WASM
 * grammar, read from the installed package (no network, no native build: P3).
 *
 * @remarks
 * Which statements are declarations, and how they are keyed, is {@link PythonDeclarationService}'s.
 * Parsing and releasing the tree are {@link TreeSitterMergeGrammar}'s.
 */
export class PythonMergeGrammar extends TreeSitterMergeGrammar {
  /**
   * Where the AST merge gets this grammar: Python files. `.pyi` is left out, because the Python
   * target writes no stub file, so none can conflict.
   */
  static readonly source: IMergeGrammarSource = {
    extensions: ['.py'],
    load: () => PythonMergeGrammar.load(),
  };

  readonly language = 'Python';

  /** Reads a parse's declarations. */
  private readonly declarations = new PythonDeclarationService();

  /**
   * Loads `tree-sitter-python`'s grammar from its pinned WASM file.
   *
   * @returns the grammar, ready to parse.
   */
  static async load(): Promise<PythonMergeGrammar> {
    const language = await TreeSitterMergeGrammar.loadLanguage(
      'tree-sitter-python',
      'tree-sitter-python.wasm',
    );
    return new PythonMergeGrammar(language);
  }

  /**
   * Tells an import.
   *
   * @param declaration - a declaration this grammar listed.
   * @returns whether it is an `import` or `from … import` statement.
   */
  isImport(declaration: IMergeDeclaration): boolean {
    return declaration.kind === pythonImportKind;
  }

  /**
   * Reads the module's declarations and, recursively, its classes' members and `__all__`'s strings.
   *
   * @param root - the module node.
   * @returns the declarations, containers before their members.
   */
  protected collectDeclarations(root: Node): IMergeDeclaration[] {
    return this.declarations.listScope(root.namedChildren, true);
  }
}
