import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';

import { Language, Parser } from 'web-tree-sitter';

import type { IMergeDeclaration } from '../interfaces/i-merge-declaration.js';
import type { IMergeGrammarSource } from '../interfaces/i-merge-grammar-source.js';
import type { IPythonParse } from '../interfaces/i-python-parse.js';
import type { IMergeGrammar } from '../ports/merge-grammar.port.js';
import { PythonDeclarationService, pythonImportKind } from './python-declaration.service.js';

/** The pinned grammar package (`tree-sitter-python`, a dependency of this package) and its WASM. */
const grammarPackage = 'tree-sitter-python';
const grammarWasmFile = 'tree-sitter-python.wasm';

/**
 * The Python merge grammar (F37, the AST merge, task 562): web-tree-sitter over the pinned
 * `tree-sitter-python` WASM, read from the installed package (no network, no native build: P3).
 *
 * @remarks
 * Which statements are declarations, and how they are keyed, is {@link PythonDeclarationService}'s.
 * Offsets are web-tree-sitter's indices, which count UTF-16 code units, as JavaScript strings do.
 */
export class PythonMergeGrammar implements IMergeGrammar<IPythonParse> {
  /**
   * Where the AST merge gets this grammar: Python files. `.pyi` is left out, because the Python
   * target writes no stub file, so none can conflict.
   */
  static readonly source: IMergeGrammarSource = {
    extensions: ['.py'],
    load: () => PythonMergeGrammar.load(),
  };

  /** The one load per process: the WASM is read and compiled once. */
  private static loading: Promise<PythonMergeGrammar> | null = null;

  readonly language = 'Python';

  /**
   * @param parser - a parser set to the Python language.
   * @param declarations - reads a parse's declarations.
   */
  private constructor(
    private readonly parser: Parser,
    private readonly declarations: PythonDeclarationService,
  ) {}

  /**
   * Loads the grammar, once per process.
   *
   * @returns the grammar, ready to parse synchronously.
   */
  static async load(): Promise<PythonMergeGrammar> {
    PythonMergeGrammar.loading ??= PythonMergeGrammar.create();
    return PythonMergeGrammar.loading;
  }

  /**
   * Reads the pinned WASM and builds the grammar.
   *
   * @returns the grammar.
   */
  private static async create(): Promise<PythonMergeGrammar> {
    await Parser.init();
    const packageJson = createRequire(import.meta.url).resolve(`${grammarPackage}/package.json`);
    const language = await Language.load(
      await readFile(join(dirname(packageJson), grammarWasmFile)),
    );
    const parser = new Parser();
    parser.setLanguage(language);
    return new PythonMergeGrammar(parser, new PythonDeclarationService());
  }

  /**
   * Parses a Python file and reads its declarations, then frees the tree.
   *
   * @param source - the file's text.
   * @returns whether the parse failed, and the declarations; a parse that gives no tree reports an
   *   error, so the file is left for the conflict review.
   */
  parse(source: string): IPythonParse {
    const tree = this.parser.parse(source);
    if (tree === null) {
      return { rootNode: { hasError: true }, declarations: [] };
    }
    try {
      const { hasError } = tree.rootNode;
      return {
        rootNode: { hasError },
        declarations: hasError
          ? []
          : this.declarations.listScope(tree.rootNode.namedChildren, true),
      };
    } finally {
      tree.delete();
    }
  }

  /**
   * Lists a parse's declarations.
   *
   * @param tree - a parse `parse` returned.
   * @returns the declarations, containers before their members.
   */
  listDeclarations(tree: IPythonParse): IMergeDeclaration[] {
    return [...tree.declarations];
  }

  /**
   * Tells an import.
   *
   * @param declaration - a declaration.
   * @returns whether it is an `import` or `from … import` statement.
   */
  isImport(declaration: IMergeDeclaration): boolean {
    return declaration.kind === pythonImportKind;
  }
}
