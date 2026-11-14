import type ts from 'typescript';

import type { ITokenTable } from './i-token-table.js';

/**
 * What the drift's cosmetic comparison needs to know about one language's source text: how its
 * comments and string literals are found, which comments are code, and its one-line imports.
 */
export interface ISourceSyntax {
  /**
   * How the TypeScript parser reads a TypeScript or JavaScript dialect, or `null` for a language
   * read with {@link ISourceSyntax.tokenTable}. Only the parser tells a regular expression from a
   * division, so these languages are never tokenised by hand.
   */
  scriptKind: ts.ScriptKind | null;
  /**
   * The comment and string delimiters the table tokenizer steps through, for a language with no
   * regular expression literal (Python, Go); `null` when {@link ISourceSyntax.scriptKind} is set.
   */
  tokenTable: ITokenTable | null;
  /**
   * A comment this matches is code, not a comment, and is kept: a directive (a Go build
   * constraint, a TypeScript triple-slash reference or `@ts-` pragma, a bundler's magic comment, a
   * Python type comment or encoding cookie) or a deprecation marker, which a user sees.
   */
  keptCommentPattern: RegExp;
  /**
   * A whole line this matches is a one-line import whose order within a run of such lines is
   * cosmetic, or `null` when no line is reordered (a parsed dialect sorts its import statements
   * instead). A side-effect import never matches, so
   * it stays where it is and ends the run.
   */
  sortableImportPattern: RegExp | null;
}
