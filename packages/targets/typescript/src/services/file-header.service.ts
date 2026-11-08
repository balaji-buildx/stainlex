import { typeScriptCommentMarker } from '../constants/typescript-comment-marker.constant.js';

/**
 * Renders `settings.file_header` as the comment block at the top of a generated source file (F34).
 *
 * @remarks
 * The config's text is the comment's content: each line is written behind the comment marker of the
 * file it goes into, `//` in TypeScript and `#` in a shell script, so one header is valid in both.
 * A header whose every non-blank line already starts with that file's marker is taken as already
 * commented and written as given, so `// Copyright` is never `// // Copyright`. Whether Stainless
 * wraps the text, or expects the user to write the markers, is UNCONFIRMED (M2-Q32).
 */
export class FileHeaderService {
  /**
   * Builds the comment block for one file.
   *
   * @param fileHeader - `settings.file_header` as written, or `null` when the config sets none.
   * @param commentMarker - what opens a comment line in the file, such as `//` or `#`.
   * @returns each line of the header behind the marker (a blank line as the bare marker), or as
   *   written when every non-blank line already starts with the marker, and one final newline;
   *   `''` when there is no header or it is only whitespace, so the file is written as if the
   *   config had set none. Line endings are LF whatever the config used (P3).
   */
  buildCommentBlock(fileHeader: string | null, commentMarker: string): string {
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

  /**
   * Builds the header of a generated TypeScript file: the configured comment, then the
   * generated-file line, as its own comment block (M2-Q32).
   *
   * @param fileHeader - `settings.file_header` as written, or `null` when the config sets none.
   * @param generatorVersion - the stainlex version that is generating the SDK.
   * @returns the configured block and a blank line, when there is a block, then
   *   `// File generated from our OpenAPI spec by stainlex <version>.` and a blank line.
   */
  buildSourceFileHeader(fileHeader: string | null, generatorVersion: string): string {
    const configuredBlock = this.buildCommentBlock(fileHeader, typeScriptCommentMarker);
    const generatedLine = `// File generated from our OpenAPI spec by stainlex ${generatorVersion}.\n\n`;
    return configuredBlock === '' ? generatedLine : `${configuredBlock}\n${generatedLine}`;
  }
}
