import { type IJsonObject, isJsonObject, isJsonValue, type JsonValue } from '@stainlex/config';

import { ReleaseFileInvalidException } from '../exceptions/release-file-invalid.exception.js';
import type { IReleaseFileFormat } from '../interfaces/i-release-file-format.js';

/** The first indented line of a JSON file: its leading whitespace is one indentation level. */
const indentPattern = /^([ \t]+)\S/m;

/** A path segment that is an array index, as `YamlSourceService.positionOf` spells it. */
const indexSegmentPattern = /^\d+$/;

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
  parseObject(text: string, file: string): IJsonObject {
    let parsed: unknown;
    try {
      parsed = JSON.parse(text);
    } catch (error) {
      const detail = error instanceof Error ? error.message : 'it is not JSON';
      throw new ReleaseFileInvalidException(file, detail);
    }
    if (!isJsonValue(parsed) || !isJsonObject(parsed)) {
      throw new ReleaseFileInvalidException(file, 'its root is not a JSON object');
    }
    return parsed;
  }

  /**
   * Reads how a file is laid out.
   *
   * @param text - the file's content.
   * @returns the first indentation level found (empty for a one-line file) and whether the text
   *   ends with a line feed.
   * @remarks
   * release-please takes the indent from `detect-indent` (`util/json-stringify.ts:25@ea20bc26`),
   * whose source is not pinned; the first indented line is the same for the uniformly indented
   * files observed, and UNCONFIRMED for any other.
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
  stringify(value: JsonValue, format: IReleaseFileFormat): string {
    const body = JSON.stringify(value, null, format.indent === '' ? undefined : format.indent);
    return format.trailingNewline ? `${body}\n` : body;
  }

  /**
   * Writes a root object back into a file's text the way release-please's `jsonStringify` does: the
   * text before the first `{` and after the last `}` is kept, and the body is written in the file's
   * own indentation, with no trailing newline of its own (`util/json-stringify.ts:17-26@ea20bc26`).
   *
   * @param content - the file's current text.
   * @param root - the root object to write.
   * @returns the file's new text.
   */
  rewriteBody(content: string, root: IJsonObject): string {
    const { indent } = this.detectFormat(content.trim());
    const body = this.stringify(root, { indent, trailingNewline: false });
    return (
      content.slice(0, content.indexOf('{')) + body + content.slice(content.lastIndexOf('}') + 1)
    );
  }

  /**
   * Names a path the way a diagnostic's `keyPath` does: `extra-files[0].type`.
   *
   * @param path - one string per object key or array index, from the root.
   * @returns the dotted form, with array indices in brackets.
   */
  formatPath(path: readonly string[]): string {
    return path.reduce<string>((formatted, segment) => {
      if (indexSegmentPattern.test(segment)) {
        return `${formatted}[${segment}]`;
      }
      return formatted === '' ? segment : `${formatted}.${segment}`;
    }, '');
  }
}
