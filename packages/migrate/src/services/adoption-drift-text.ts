import { compareOrdinal } from '@stainlex/surface';
import ts from 'typescript';

import type { ISourceSyntax } from '../interfaces/i-source-syntax.js';
import type { ISourceToken } from '../interfaces/i-source-token.js';
import type { IStringQuote } from '../interfaces/i-string-quote.js';
import type { ITokenTable } from '../interfaces/i-token-table.js';

/** What a file starts with that its statements do not show: a byte order mark and a hashbang line. */
const fileHeaderPattern = /^\uFEFF?(?:#![^\r\n\u2028\u2029]*)?/;

/** Prints statements without their comments, laid out the one way the printer lays them out. */
const printer = ts.createPrinter({ removeComments: true, newLine: ts.NewLineKind.LineFeed });

/**
 * Sorts each contiguous run of sortable items in place. A run is never merged with another, so an
 * import never moves past code that could shadow it.
 *
 * @param items - the lines or statements, in order.
 * @param isSortable - whether the item at an index belongs to a run.
 * @returns the items with every run sorted ordinally.
 */
function sortRuns(items: readonly string[], isSortable: (index: number) => boolean): string[] {
  const sorted: string[] = [];
  let run: string[] = [];
  items.forEach((item, index) => {
    if (isSortable(index)) {
      run.push(item);
      return;
    }
    sorted.push(...run.sort(compareOrdinal), item);
    run = [];
  });
  return [...sorted, ...run.sort(compareOrdinal)];
}

/**
 * Says whether a string literal the table tokenizer closed may have been closed early: an f-string
 * (Python 3.12 lets a substitution reuse the literal's own quote) whose braces are left open.
 *
 * @param content - the source text.
 * @param start - where the literal's opening delimiter starts.
 * @param literal - the literal as read, delimiters included.
 * @param table - the language's delimiters.
 * @returns whether the reading is in doubt.
 */
function isCutFormattedString(
  content: string,
  start: number,
  literal: string,
  table: ITokenTable,
): boolean {
  const prefix = content.slice(Math.max(0, start - 3), start);
  if (table.formattedStringPrefix?.test(prefix) !== true) {
    return false;
  }
  const braces = literal.replaceAll('{{', '').replaceAll('}}', '');
  return braces.split('{').length > braces.split('}').length;
}

/**
 * Takes a string literal whose closing delimiter was found.
 *
 * @param content - the source text.
 * @param start - where its opening delimiter starts.
 * @param end - the index just after its closing delimiter.
 * @param table - the language's delimiters.
 * @returns the literal, or `null` for an f-string that may have been closed early.
 */
function closeString(
  content: string,
  start: number,
  end: number,
  table: ITokenTable,
): ISourceToken | null {
  const literal = content.slice(start, end);
  return isCutFormattedString(content, start, literal, table) ? null : { text: literal, end };
}

/**
 * Reads a whole string literal, verbatim.
 *
 * @param content - the source text.
 * @param start - where its opening delimiter starts.
 * @param quote - its delimiter rules.
 * @param table - the language's delimiters.
 * @returns the literal, or `null` when it is unterminated, breaks a line it may not span, or is an
 *   f-string that may have been closed early.
 */
function readString(
  content: string,
  start: number,
  quote: IStringQuote,
  table: ITokenTable,
): ISourceToken | null {
  let cursor = start + quote.delimiter.length;
  while (cursor < content.length) {
    if (content.startsWith(quote.delimiter, cursor)) {
      return closeString(content, start, cursor + quote.delimiter.length, table);
    }
    if (/[\r\n]/.test(content[cursor] ?? '') && !quote.isMultiline) {
      return null;
    }
    cursor += quote.hasEscapes && content[cursor] === '\\' ? 2 : 1;
  }
  return null;
}

/**
 * Reads a comment, dropping it unless it is code (a directive or marker the syntax keeps).
 *
 * @param comment - the comment's text.
 * @param end - the index just after it.
 * @param keptCommentPattern - what a comment that is code matches.
 * @returns the token.
 */
function toCommentToken(comment: string, end: number, keptCommentPattern: RegExp): ISourceToken {
  return { text: keptCommentPattern.test(comment) ? comment : '', end };
}

/**
 * Reads the piece of source at a position: a comment, a string literal, an escaped character or
 * one plain character. A line comment ends at `\r` or `\n`.
 *
 * @param content - the source text.
 * @param start - the position.
 * @param table - the language's delimiters.
 * @param keptCommentPattern - what a comment that is code matches.
 * @returns the piece, or `null` when the text there is not understood.
 */
function readToken(
  content: string,
  start: number,
  table: ITokenTable,
  keptCommentPattern: RegExp,
): ISourceToken | null {
  const { blockComment } = table;
  if (content.startsWith(table.lineComment, start)) {
    const lineEnd = content.slice(start).search(/[\r\n]/);
    const end = lineEnd === -1 ? content.length : start + lineEnd;
    return toCommentToken(content.slice(start, end), end, keptCommentPattern);
  }
  if (blockComment !== null && content.startsWith(blockComment.open, start)) {
    const close = content.indexOf(blockComment.close, start + blockComment.open.length);
    const end = close + blockComment.close.length;
    return close === -1 ? null : toCommentToken(content.slice(start, end), end, keptCommentPattern);
  }
  const quote = table.quotes.find(({ delimiter }) => content.startsWith(delimiter, start));
  if (quote !== undefined) {
    return readString(content, start, quote, table);
  }
  const end = start + (content[start] === '\\' ? 2 : 1);
  return { text: content.slice(start, end), end };
}

/**
 * Splits the source text of a language with no regular expression literals into lines without
 * comments, stepping over string literals whole: a line break inside a literal stays inside its
 * line, so no placeholder stands in for it.
 *
 * @param content - the source text.
 * @param table - the language's delimiters.
 * @param keptCommentPattern - what a comment that is code matches.
 * @returns the lines, or `null` when any of the text is not understood.
 */
function splitTableLines(
  content: string,
  table: ITokenTable,
  keptCommentPattern: RegExp,
): string[] | null {
  const lines: string[] = [];
  let line = '';
  let cursor = 0;
  while (cursor < content.length) {
    const token = readToken(content, cursor, table, keptCommentPattern);
    if (token === null) {
      return null;
    }
    const isLineEnd = token.text === '\n' || token.text === '\r';
    lines.push(...(isLineEnd ? [line] : []));
    line = isLineEnd ? '' : `${line}${token.text}`;
    cursor = token.end;
  }
  return [...lines, line];
}

/**
 * Lists every comment of a parsed TypeScript file that is code, in source order, as the parser
 * places comments: the trivia around each token, never text inside a literal.
 *
 * @param sourceFile - the parsed file.
 * @param keptCommentPattern - what a comment that is code matches.
 * @returns the kept comments' text.
 */
function listKeptComments(sourceFile: ts.SourceFile, keptCommentPattern: RegExp): string[] {
  const { text } = sourceFile;
  const keptByStart = new Map<number, string>();
  const visit = (node: ts.Node): void => {
    const isDocumentation =
      node.kind >= ts.SyntaxKind.FirstJSDocNode && node.kind <= ts.SyntaxKind.LastJSDocNode;
    const children = isDocumentation ? [] : node.getChildren(sourceFile);
    children.forEach(visit);
    const isToken = !isDocumentation && children.length === 0;
    const ranges = isToken
      ? [
          ...(ts.getLeadingCommentRanges(text, node.pos) ?? []),
          ...(ts.getTrailingCommentRanges(text, node.end) ?? []),
        ]
      : [];
    for (const { pos, end } of ranges) {
      keptByStart.set(pos, text.slice(pos, end));
    }
  };
  visit(sourceFile);
  return [...keptByStart.entries()]
    .sort(([left], [right]) => left - right)
    .map(([, comment]) => comment)
    .filter((comment) => keptCommentPattern.test(comment));
}

/**
 * Says whether the parser read a file with no syntax error.
 *
 * @param sourceFile - the parsed file.
 * @returns whether it has no parse diagnostic. `parseDiagnostics` is not in the TypeScript API's
 *   types; when it cannot be read as a list, the file is taken to have errors, so it fails safe.
 */
function hasNoParseErrors(sourceFile: ts.SourceFile): boolean {
  const diagnostics = 'parseDiagnostics' in sourceFile ? sourceFile.parseDiagnostics : undefined;
  return Array.isArray(diagnostics) && diagnostics.length === 0;
}

/**
 * Writes the form of a TypeScript or JavaScript file that two cosmetically equal files share
 * (coordinator ruling on task 621, fix round 2). The parser reads it, so a regular expression, a
 * division and a template substitution are told apart as the language does. The printer prints
 * each statement without comments, so layout and comment wording drop out. Each run of imports that
 * bind names is sorted; a side-effect import never moves. The comments that are code, a byte order
 * mark and a hashbang must be identical on both sides.
 *
 * @param content - the file's text.
 * @param scriptKind - how the parser reads it.
 * @param keptCommentPattern - what a comment that is code matches.
 * @returns the normalised form, or `null` when the parser reports any syntax error.
 */
function normaliseTypeScript(
  content: string,
  scriptKind: ts.ScriptKind,
  keptCommentPattern: RegExp,
): string | null {
  const sourceFile = ts.createSourceFile(
    'drift',
    content,
    ts.ScriptTarget.Latest,
    true,
    scriptKind,
  );
  if (!hasNoParseErrors(sourceFile)) {
    return null;
  }
  const { statements } = sourceFile;
  const printed = statements.map((statement) =>
    printer.printNode(ts.EmitHint.Unspecified, statement, sourceFile),
  );
  const isSortable = (index: number): boolean => {
    const statement = statements[index];
    return (
      statement !== undefined &&
      ts.isImportDeclaration(statement) &&
      statement.importClause !== undefined
    );
  };
  return JSON.stringify([
    fileHeaderPattern.exec(content)?.[0] ?? '',
    sortRuns(printed, isSortable),
    listKeptComments(sourceFile, keptCommentPattern),
  ]);
}

/**
 * Writes the form of a source file that two cosmetically equal files share (M7 design §3.3 step
 * 4). TypeScript and JavaScript go through the parser and printer. Python and Go go through their
 * delimiter table: comments removed (directives and deprecation markers kept), trailing whitespace
 * and blank lines dropped outside string literals, each run of one-line imports sorted, and
 * indentation kept, because in Python it is code. The caller formats both sides with the target's
 * pinned formatter first.
 *
 * @param content - the file's text, formatted.
 * @param syntax - its language's rules.
 * @returns the normalised form, or `null` when the text is not understood, so the file is never
 *   cosmetic.
 */
export function normaliseCosmetics(content: string, syntax: ISourceSyntax): string | null {
  const { scriptKind, tokenTable, keptCommentPattern, sortableImportPattern } = syntax;
  if (scriptKind !== null) {
    return normaliseTypeScript(content, scriptKind, keptCommentPattern);
  }
  const lines =
    tokenTable === null ? null : splitTableLines(content, tokenTable, keptCommentPattern);
  if (lines === null) {
    return null;
  }
  const kept = lines.map((line) => line.trimEnd()).filter((line) => line !== '');
  return JSON.stringify(
    sortRuns(kept, (index) => sortableImportPattern?.test(kept[index] ?? '') === true),
  );
}
