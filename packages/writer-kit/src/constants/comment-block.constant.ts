/**
 * Renders `settings.file_header` as the comment block at the top of a generated file (F34), for any
 * target's comment marker.
 *
 * @remarks
 * The config's text is the comment's content: each line is written behind the comment marker of the
 * file it goes into, `//` in TypeScript and `#` in Python or a shell script, so one header is valid in
 * each. A header whose every non-blank line already starts with that file's marker is taken as
 * already commented and written as given, so `// Copyright` is never `// // Copyright`. Whether
 * Stainless wraps the text, or expects the user to write the markers, is UNCONFIRMED (M2-Q32).
 *
 * @param fileHeader - `settings.file_header` as written, or `null` when the config sets none.
 * @param commentMarker - what opens a comment line in the file, such as `//` or `#`.
 * @returns each line of the header behind the marker (a blank line as the bare marker), or as
 *   written when every non-blank line already starts with the marker, and one final newline; `''`
 *   when there is no header or it is only whitespace, so the file is written as if the config had
 *   set none. Line endings are LF whatever the config used (P3).
 */
export function buildCommentBlock(fileHeader: string | null, commentMarker: string): string {
  if (fileHeader === null || fileHeader.trim() === '') {
    return '';
  }
  const lines = fileHeader.trimEnd().split(/\r?\n/);
  const isCommented = lines
    .filter((line) => line.trim() !== '')
    .every((line) => line.startsWith(commentMarker));
  if (isCommented) {
    const keptLines = lines.map((line) => (line.trim() === '' ? commentMarker : line.trimEnd()));
    return `${keptLines.join('\n')}\n`;
  }
  const prefixedLines = lines.map((line) => `${commentMarker} ${line}`.trimEnd());
  return `${prefixedLines.join('\n')}\n`;
}
