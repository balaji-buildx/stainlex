import { type IJsonObject, isJsonObject, isJsonValue, type JsonValue } from '@stainlex/config';

import { ReleaseFileInvalidException } from '../exceptions/release-file-invalid.exception.js';
import type { IJsonFrame } from '../interfaces/i-json-frame.js';
import type { IJsonPosition, ReleaseJsonPath } from '../interfaces/i-json-position.js';
import type { IReleaseFileFormat } from '../interfaces/i-release-file-format.js';

/** The first indented line of a JSON file: its leading whitespace is one indentation level. */
const indentPattern = /^([ \t]+)\S/m;

/** One JSON token: a string, a structural character, or a bare literal. */
const jsonTokenPattern = /"(?:[^"\\]|\\.)*"|[{}[\]:,]|[^\s"{}[\]:,]+/g;

/**
 * Reads and writes the JSON files release-please owns, keeping their layout, and finds where a
 * key sits in one.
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
   * Names a path the way a diagnostic's `keyPath` does: `extra-files[0].type`.
   *
   * @param path - the route to the value.
   * @returns the dotted form, with array indices in brackets.
   */
  formatPath(path: ReleaseJsonPath): string {
    return path.reduce<string>((formatted, segment) => {
      if (typeof segment === 'number') {
        return `${formatted}[${String(segment)}]`;
      }
      return formatted === '' ? segment : `${formatted}.${segment}`;
    }, '');
  }

  /**
   * Finds where a key or array element starts in a JSON text.
   *
   * @param text - the file's content.
   * @param path - the route to the key (or the array element).
   * @returns its line and column, from 1; `1:1` when the text has no such path.
   */
  locate(text: string, path: ReleaseJsonPath): IJsonPosition {
    const offset = this.findOffset(text, path) ?? 0;
    const before = text.slice(0, offset);
    return {
      line: before.split('\n').length,
      column: offset - before.lastIndexOf('\n'),
    };
  }

  private findOffset(text: string, path: ReleaseJsonPath): number | null {
    const frames: IJsonFrame[] = [];
    for (const match of text.matchAll(jsonTokenPattern)) {
      if (this.startsEntryAt(frames, match[0], path)) {
        return match.index;
      }
      this.advance(frames, match[0]);
    }
    return null;
  }

  /** Whether the token opens the key or array element at `path`; records a key as the frame's segment. */
  private startsEntryAt(frames: IJsonFrame[], token: string, path: ReleaseJsonPath): boolean {
    const top = frames.at(-1);
    if (top?.isAwaitingEntry !== true || ',}]'.includes(token)) {
      return false;
    }
    if (!top.isArray) {
      const key: unknown = JSON.parse(token);
      top.segment = typeof key === 'string' ? key : token;
    }
    top.isAwaitingEntry = false;
    return (
      frames.length === path.length && frames.every((frame, index) => frame.segment === path[index])
    );
  }

  private advance(frames: IJsonFrame[], token: string): void {
    const top = frames.at(-1);
    if (token === '{' || token === '[') {
      frames.push({ isArray: token === '[', segment: 0, isAwaitingEntry: true });
    } else if (token === '}' || token === ']') {
      frames.pop();
    } else if (token === ',' && top !== undefined) {
      top.isAwaitingEntry = true;
      top.segment = top.isArray ? Number(top.segment) + 1 : top.segment;
    }
  }
}
