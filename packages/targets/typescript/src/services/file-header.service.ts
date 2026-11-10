import { buildCommentBlock } from '@stainlex/writer-kit';

import { typeScriptCommentMarker } from '../constants/typescript-comment-marker.constant.js';

/**
 * Renders `settings.file_header` as the comment block at the top of a generated source file (F34).
 *
 * @remarks
 * The comment rule is writer-kit's `buildCommentBlock`, which every target shares.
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
    return buildCommentBlock(fileHeader, commentMarker);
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
