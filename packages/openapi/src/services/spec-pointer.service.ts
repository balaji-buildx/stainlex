import type { ISpecLocation } from '@stainlex/diagnostics';
import type { IParsedYaml } from '@stainlex/source-positions';

import type { IPointerPositionIndex } from '../interfaces/i-pointer-position-index.js';

/**
 * Converts between the path segments the YAML parser reports and RFC 6901 JSON pointers, and
 * indexes a parsed spec's positions by pointer.
 *
 * @remarks
 * The one place that knows pointer syntax, so the loader, the validator and the resolver cannot
 * escape or unescape differently.
 */
export class SpecPointerService {
  /**
   * Writes the JSON pointer of a node.
   *
   * @param segments - one string per mapping key or sequence index, from the root.
   * @returns the pointer: empty for the root, `/paths/~1accounts/get` for a path.
   * @remarks
   * `~` is escaped before `/`, because escaping `/` first would turn its `~1` into `~01`.
   */
  format(segments: readonly string[]): string {
    return segments
      .map((segment) => `/${segment.replaceAll('~', '~0').replaceAll('/', '~1')}`)
      .join('');
  }

  /**
   * Splits a JSON pointer into plain segments.
   *
   * @param jsonPointer - an RFC 6901 pointer without the leading `#`.
   * @returns the segments, or `null` when the pointer is not empty and does not start with `/`.
   * @remarks
   * `~1` is unescaped before `~0`, the reverse of `format`, so `~01` reads as the literal `~1`.
   */
  parse(jsonPointer: string): readonly string[] | null {
    if (jsonPointer === '') {
      return [];
    }
    if (!jsonPointer.startsWith('/')) {
      return null;
    }
    return jsonPointer
      .slice(1)
      .split('/')
      .map((token) => token.replaceAll('~1', '/').replaceAll('~0', '~'));
  }

  /**
   * Indexes every node of a parsed spec by pointer.
   *
   * @param parsed - the parsed spec.
   * @param file - the POSIX file name every location carries.
   * @returns the index. The root is always present: it sits where the first key sits, or at 1:1 for
   *   an empty document.
   */
  buildIndex(parsed: IParsedYaml, file: string): IPointerPositionIndex {
    const locationsByPointer = new Map<string, ISpecLocation>();
    const [firstEntry] = parsed.entries;
    locationsByPointer.set('', {
      file,
      line: firstEntry?.position.line ?? 1,
      column: firstEntry?.position.column ?? 1,
      jsonPointer: '',
    });
    for (const entry of parsed.entries) {
      const jsonPointer = this.format(entry.segments);
      locationsByPointer.set(jsonPointer, {
        file,
        line: entry.position.line,
        column: entry.position.column,
        jsonPointer,
      });
    }
    return {
      positionOf: (jsonPointer) => locationsByPointer.get(jsonPointer) ?? null,
      configOriginOf: () => null,
    };
  }

  /**
   * Finds the position of a node, or of its nearest ancestor that has one.
   *
   * @param index - the spec's position index.
   * @param jsonPointer - the node a finding is about, which may not exist (a missing required key).
   * @returns the closest known location, which is the root's at worst.
   */
  locateNearest(index: IPointerPositionIndex, jsonPointer: string): ISpecLocation | null {
    let candidate = jsonPointer;
    while (candidate !== '') {
      const location = index.positionOf(candidate);
      if (location !== null) {
        return location;
      }
      candidate = candidate.slice(0, candidate.lastIndexOf('/'));
    }
    return index.positionOf('');
  }
}
