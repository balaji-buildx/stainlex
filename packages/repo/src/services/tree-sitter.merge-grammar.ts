import { existsSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { Language, type Node, Parser } from 'web-tree-sitter';

import { shippedMergeGrammarDirectory } from '../constants/merge-grammar-directory.constant.js';
import type { IDeclarationParse } from '../interfaces/i-declaration-parse.js';
import type { IMergeDeclaration } from '../interfaces/i-merge-declaration.js';
import type { IMergeGrammar } from '../ports/merge-grammar.port.js';

/** Resolves a grammar package installed beside this one, so its WASM file is read from disk. */
const requireFromHere = createRequire(import.meta.url);

/**
 * Where the action's bundle ships the grammar files (M6 task 596): `shippedMergeGrammarDirectory`
 * under `dist/tree/`. The bundle points this file's `import.meta.url` at its own place under
 * `dist/tree/`, mirroring `packages/repo/src/services/`, so `dist/tree/` is four levels up; in a source
 * checkout the same path is the repository root, which has no such directory, so the grammar packages
 * are read instead.
 */
const shippedGrammarDirectory = join(
  fileURLToPath(new URL('../../../../', import.meta.url)),
  shippedMergeGrammarDirectory,
);

/**
 * Finds a grammar's WASM file: the copy the action's bundle ships, else the one in its npm package.
 *
 * @param packageName - the package that ships it, for example `tree-sitter-go`.
 * @param wasmFile - the file's name in the package's root.
 * @returns its absolute path.
 * @throws Error when neither copy exists (Node's own resolution error for the package).
 */
export function resolveGrammarWasmPath(packageName: string, wasmFile: string): string {
  const shipped = join(shippedGrammarDirectory, wasmFile);
  if (existsSync(shipped)) {
    return shipped;
  }
  return join(dirname(requireFromHere.resolve(`${packageName}/package.json`)), wasmFile);
}

/**
 * What every web-tree-sitter merge grammar shares (F37, the AST merge): loading the pinned WASM
 * grammar, and parsing into an {@link IDeclarationParse} whose web-tree-sitter tree is released at
 * once. A language adds its declaration rules and its import rule.
 *
 * @remarks
 * The spans a grammar reports are web-tree-sitter's `startIndex` and `endIndex`, which count UTF-16
 * code units in 0.27.1 and so index the JavaScript string that was parsed, as the port requires.
 */
export abstract class TreeSitterMergeGrammar implements IMergeGrammar<IDeclarationParse> {
  /** The language's name, as `Repo/SemanticMergeApplied` names it. */
  abstract readonly language: string;

  /** The parser, set to the grammar's language. */
  private readonly parser: Parser;

  /**
   * @param language - the loaded WASM grammar.
   */
  protected constructor(language: Language) {
    this.parser = new Parser();
    this.parser.setLanguage(language);
  }

  /**
   * Loads a WASM grammar shipped in an npm package, from disk (P8: nothing is fetched).
   *
   * @param packageName - the package that ships it, for example `tree-sitter-typescript`.
   * @param wasmFile - the file's name in the package's root.
   * @returns the language.
   * @remarks
   * `Parser.init` loads the runtime once per process: web-tree-sitter keeps the module it made and
   * returns it on every later call, so each grammar may call it.
   */
  protected static async loadLanguage(packageName: string, wasmFile: string): Promise<Language> {
    await Parser.init();
    return Language.load(await readFile(resolveGrammarWasmPath(packageName, wasmFile)));
  }

  /**
   * Parses a file and reads its declarations.
   *
   * @param source - the file's text.
   * @returns whether the parse failed and, when it did not, the declarations. A parse that gives
   *   no tree at all reports an error, so the file is left for the conflict review.
   */
  parse(source: string): IDeclarationParse {
    const tree = this.parser.parse(source);
    if (tree === null) {
      return { rootNode: { hasError: true }, declarations: [] };
    }
    try {
      const { hasError } = tree.rootNode;
      return {
        rootNode: { hasError },
        declarations: hasError ? [] : this.collectDeclarations(tree.rootNode, source),
      };
    } finally {
      tree.delete();
    }
  }

  /**
   * Lists the declarations a parse read.
   *
   * @param tree - a parse `parse` returned.
   * @returns the declarations, containers before their members.
   */
  listDeclarations(tree: IDeclarationParse): IMergeDeclaration[] {
    return [...tree.declarations];
  }

  /**
   * Tells an import from any other declaration.
   *
   * @param declaration - one of the declarations `listDeclarations` returned.
   * @returns whether the merge treats it as an import.
   */
  abstract isImport(declaration: IMergeDeclaration): boolean;

  /**
   * Reads the declarations of a cleanly parsed file, while its tree is alive.
   *
   * @param root - the tree's root node.
   * @param source - the file's text.
   * @returns the top-level declarations and the members of containers.
   */
  protected abstract collectDeclarations(root: Node, source: string): IMergeDeclaration[];
}
