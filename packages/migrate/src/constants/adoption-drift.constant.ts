import ts from 'typescript';

import { ParityCheckKind } from '../enums/parity-check-kind.enum.js';
import type { ISourceSyntax } from '../interfaces/i-source-syntax.js';
import type { IStringQuote } from '../interfaces/i-string-quote.js';

/** The code raised for generator drift a user can observe (F4, repo adoption §7). */
export const publicSurfaceDriftCode = 'Adoption/PublicSurfaceDrift';

/** Each parity check's number in output parity (§3 is check 1, §4 check 2, §5 check 3). */
export const parityCheckNumbers: Readonly<Record<ParityCheckKind, number>> = {
  [ParityCheckKind.compiledTests]: 1,
  [ParityCheckKind.surface]: 2,
  [ParityCheckKind.wire]: 3,
};

/** How many internal paths a parity difference's message names before it counts the rest. */
export const listedPathLimit = 5;

/**
 * Path prefixes of the scaffolding drift class: workflows and `scripts/`, where `scripts/mock` holds
 * the mock-server wiring (repo adoption §4 step 3, M7 design §3.3 step 4). That the mock-server
 * wiring lives only under `scripts/` is UNCONFIRMED.
 */
export const scaffoldingPathPrefixes: readonly string[] = ['.github/workflows/', 'scripts/'];

/** Whole paths of the scaffolding drift class (M7 design §3.3 step 4). */
export const scaffoldingPaths: readonly string[] = ['.stats.yml'];

/** A single-line string with backslash escapes, delimited by `delimiter`. */
const escapedLine = (delimiter: string): IStringQuote => ({
  delimiter,
  isMultiline: false,
  hasEscapes: true,
});

/**
 * Kept as code in TypeScript and JavaScript: triple-slash references; `@ts-` directives in any
 * comment form TypeScript honours; `@deprecated` (an IDE strikes the symbol through), in any case;
 * pure annotations; bundler magic comments (webpack's `webpackIgnore:` and its kin, `@vite-ignore`),
 * which change how a consumer's bundler treats the code; legal comments (`/*!`, `@license`,
 * `@preserve`); and source map links.
 */
const typescriptKeptComments =
  /^\/\/\/|^(?:\/|\*)*\s*@ts-|@deprecated|[#@]__(?:PURE|NO_SIDE_EFFECTS)__|webpack[A-Z]\w*\s*:|@vite-ignore|^\/\*!|@license|@preserve|^\/\/[#@]\s*source(?:Mapping)?URL=/i;

/**
 * A TypeScript or JavaScript dialect, read with the TypeScript parser and printer (coordinator
 * ruling on task 621, fix round 2). Imports are sorted on the parsed statements, so no line pattern
 * is needed.
 *
 * @param scriptKind - how the parser reads the file.
 * @returns the syntax.
 */
const parsedSyntax = (scriptKind: ts.ScriptKind): ISourceSyntax => ({
  scriptKind,
  tokenTable: null,
  keptCommentPattern: typescriptKeptComments,
  sortableImportPattern: null,
});

/**
 * Python: a `from __future__` import must come first, so it is never reordered. A comment naming a
 * deprecation (`deprecated`, `.. deprecated::`) is kept as code.
 */
const pythonSyntax: ISourceSyntax = {
  scriptKind: null,
  tokenTable: {
    lineComment: '#',
    blockComment: null,
    formattedStringPrefix: /(?:^|[^\w])[rRbBuU]?[fF][rR]?$/,
    quotes: [
      { delimiter: '"""', isMultiline: true, hasEscapes: true },
      { delimiter: "'''", isMultiline: true, hasEscapes: true },
      escapedLine('"'),
      escapedLine("'"),
    ],
  },
  keptCommentPattern: /^#(?:!|\s*type:|.*coding[:=])|deprecated/i,
  sortableImportPattern:
    /^(?:import\s+[\w.]+(?:\s+as\s+\w+)?(?:\s*,\s*[\w.]+(?:\s+as\s+\w+)?)*|from\s+(?!__future__\b)[\w.]+\s+import\s+[\w\s,*]+)$/,
};

/**
 * Go: `gofmt` already orders imports, so none is reordered. Build constraints, directives and a
 * `Deprecated:` paragraph (Go's deprecation convention) are code.
 */
const goSyntax: ISourceSyntax = {
  scriptKind: null,
  tokenTable: {
    lineComment: '//',
    blockComment: { open: '/*', close: '*/' },
    formattedStringPrefix: null,
    quotes: [
      escapedLine('"'),
      escapedLine("'"),
      { delimiter: '`', isMultiline: true, hasEscapes: false },
    ],
  },
  keptCommentPattern: /^\/\/(?:go:|\s*\+build|line )|deprecated:/i,
  sortableImportPattern: null,
};

/**
 * The languages whose files can be cosmetic drift, by file extension. A file of any other kind is
 * never cosmetic: its changes are internal at best. The comment, string and import rules are
 * stainlex's own (UNCONFIRMED); they follow output parity §6, which lists formatting, comment
 * wording and import order as drift no user can observe.
 */
export const sourceSyntaxByExtension: ReadonlyMap<string, ISourceSyntax> = new Map([
  ['.ts', parsedSyntax(ts.ScriptKind.TS)],
  ['.mts', parsedSyntax(ts.ScriptKind.TS)],
  ['.cts', parsedSyntax(ts.ScriptKind.TS)],
  ['.tsx', parsedSyntax(ts.ScriptKind.TSX)],
  ['.js', parsedSyntax(ts.ScriptKind.JS)],
  ['.mjs', parsedSyntax(ts.ScriptKind.JS)],
  ['.cjs', parsedSyntax(ts.ScriptKind.JS)],
  ['.jsx', parsedSyntax(ts.ScriptKind.JSX)],
  ['.py', pythonSyntax],
  ['.pyi', pythonSyntax],
  ['.go', goSyntax],
]);
