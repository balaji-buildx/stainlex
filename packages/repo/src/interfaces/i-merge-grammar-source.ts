import type { IMergeGrammar } from '../ports/merge-grammar.port.js';

/**
 * Where the AST merge gets the grammar for a kind of file (F37): the file extensions it covers and
 * how to load it.
 */
export interface IMergeGrammarSource {
  /** The extensions it covers, lower-case and with the dot, for example `.ts`. */
  readonly extensions: readonly string[];

  /**
   * Loads the grammar from its pinned WASM file. Nothing is fetched.
   *
   * @returns the grammar, ready to parse.
   */
  load(): Promise<IMergeGrammar>;
}
