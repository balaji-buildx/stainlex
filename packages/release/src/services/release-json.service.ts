import { ReleaseFileInvalidException } from '../exceptions/release-file-invalid.exception.js';
import type { IReleaseFileFormat } from '../interfaces/i-release-file-format.js';
import type { IReleaseJsonObject, ReleaseJsonValue } from '../interfaces/i-release-json.js';

/** The first indented line of a JSON file: its leading whitespace is one indentation level. */
const indentPattern = /^([ \t]+)\S/m;

/**
 * Reads and writes the JSON files release-please owns, keeping their layout.
 *
 * @remarks
 * `JSON.parse` keeps keys in the order the file gives them (except keys that are array indices,
 * which no release file has), and `JSON.stringify` writes them back in that order, so a file that
 * is rewritten with its own {@link IReleaseFileFormat} is byte-identical when nothing changed.
 * Line endings are LF on write (P3); a file read with CRLF is rewritten with LF.
 */
export class ReleaseJsonService {
  /**
   * Parses a file whose root is an object.
   *
   * @param text - the file's content.
   * @param file - the file's path, for the error.
   * @returns the root object.
   * @throws ReleaseFileInvalidException when the text is not JSON or its root is not an object.
   */
  parseObject(text: string, file: string): IReleaseJsonObject {
    let parsed: unknown;
    try {
      parsed = JSON.parse(text);
    } catch (error) {
      const detail = error instanceof Error ? error.message : 'it is not JSON';
      throw new ReleaseFileInvalidException(file, detail);
    }
    if (!this.isObject(parsed)) {
      throw new ReleaseFileInvalidException(file, 'its root is not a JSON object');
    }
    return parsed;
  }

  /**
   * Whether a JSON value is an object rather than an array, a scalar or nothing. `Array.isArray`
   * alone does not narrow a read-only array out of a union.
   *
   * @param value - the value, if there is one; a value that came from `JSON.parse` is JSON all the way down.
   * @returns the narrowing.
   */
  isObject(value: unknown): value is IReleaseJsonObject {
    return typeof value === 'object' && value !== null && !Array.isArray(value);
  }

  /**
   * Whether a value is an array.
   *
   * @param value - the value, if there is one.
   * @returns the narrowing.
   */
  isArray(value: unknown): value is readonly ReleaseJsonValue[] {
    return Array.isArray(value);
  }

  /**
   * Reads how a file is laid out.
   *
   * @param text - the file's content.
   * @returns the first indentation level found (empty for a one-line file) and whether the text
   *   ends with a line feed.
   */
  detectFormat(text: string): IReleaseFileFormat {
    return {
      indent: indentPattern.exec(text)?.[1] ?? '',
      trailingNewline: text.endsWith('\n'),
    };
  }

  /**
   * Writes a value in a file's layout.
   *
   * @param value - the JSON to write.
   * @param format - the layout to write it in.
   * @returns the file's content.
   */
  stringify(value: ReleaseJsonValue, format: IReleaseFileFormat): string {
    const body = JSON.stringify(value, null, format.indent === '' ? undefined : format.indent);
    return format.trailingNewline ? `${body}\n` : body;
  }
}
