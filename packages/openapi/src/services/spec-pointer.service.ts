import { type IJsonObject, isJsonArray, type JsonValue } from '@stainlex/config';
import type { IDiagnosticLocation, ISpecLocation } from '@stainlex/diagnostics';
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
   * Reads the node a pointer addresses.
   *
   * @param document - the document to read.
   * @param jsonPointer - an RFC 6901 pointer without the leading `#`.
   * @returns the node, or `undefined` when the document has none there or the pointer is not one.
   * @remarks
   * Only own keys are followed, so a pointer naming `__proto__` or `constructor` never reaches
   * an object's prototype.
   */
  readAt(document: JsonValue, jsonPointer: string): JsonValue | undefined {
    let node: JsonValue | undefined = document;
    for (const segment of this.parse(jsonPointer) ?? [undefined]) {
      if (segment === undefined || !this.isContainer(node) || !Object.hasOwn(node, segment)) {
        return undefined;
      }
      node = isJsonArray(node) ? node[Number(segment)] : node[segment];
    }
    return node;
  }

  /**
   * Builds a copy of a document with one node written, added or removed.
   *
   * @param document - the document; it is not changed.
   * @param jsonPointer - the node's pointer. Its parent must exist; an array index may be the
   *   array's length, which appends.
   * @param child - the node's new value, or `undefined` to remove it. Removing an array item
   *   shifts the later items down one.
   * @returns the new document. Only the containers on the pointer's path are rebuilt; every other
   *   node is shared with `document`, which is safe because documents are read-only.
   * @remarks
   * Keys are written as own data properties, so a key named `__proto__` from a config is a plain
   * property, never a prototype change. An existing key keeps its place among its siblings.
   */
  writeAt(document: IJsonObject, jsonPointer: string, child: JsonValue | undefined): IJsonObject {
    const segments = this.parse(jsonPointer) ?? [];
    if (segments.length === 0) {
      return this.isContainer(child) && !isJsonArray(child) ? child : document;
    }
    return this.writeWithin(document, segments, child);
  }

  /**
   * @param jsonPointer - a node's pointer, not the root's.
   * @returns its parent's pointer.
   */
  parentOf(jsonPointer: string): string {
    return jsonPointer.slice(0, jsonPointer.lastIndexOf('/'));
  }

  /**
   * @param jsonPointer - a node's pointer.
   * @param key - one of its keys or indices, unescaped.
   * @returns the child's pointer.
   */
  childOf(jsonPointer: string, key: string): string {
    return `${jsonPointer}${this.format([key])}`;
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
   * Locates a node for a diagnostic: its spec position, or its nearest ancestor's, and the
   * transform that wrote it.
   *
   * @param index - the spec's position index.
   * @param jsonPointer - the node a finding is about, which may not exist.
   * @returns both halves of the location. `config` names the transform entry when one wrote the
   *   node or the subtree around it, so a transform that breaks the spec points at itself (F5).
   */
  locateNode(index: IPointerPositionIndex, jsonPointer: string): IDiagnosticLocation {
    return {
      spec: this.locateNearest(index, jsonPointer),
      config: index.configOriginOf(jsonPointer),
      surface: null,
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

  private isContainer(value: JsonValue | undefined): value is IJsonObject | readonly JsonValue[] {
    return typeof value === 'object' && value !== null;
  }

  private writeWithin<T extends IJsonObject | readonly JsonValue[]>(
    container: T,
    segments: readonly string[],
    child: JsonValue | undefined,
  ): T;
  private writeWithin(
    container: IJsonObject | readonly JsonValue[],
    segments: readonly string[],
    child: JsonValue | undefined,
  ): IJsonObject | readonly JsonValue[] {
    const [key = '', ...rest] = segments;
    const current = isJsonArray(container) ? container[Number(key)] : container[key];
    let next = child;
    if (rest.length > 0) {
      if (!this.isContainer(current)) {
        return container;
      }
      next = this.writeWithin(current, rest, child);
    }
    return isJsonArray(container)
      ? this.withItem(container, Number(key), next)
      : this.withKey(container, key, next);
  }

  private withItem(
    items: readonly JsonValue[],
    index: number,
    child: JsonValue | undefined,
  ): readonly JsonValue[] {
    return child === undefined
      ? items.filter((_, position) => position !== index)
      : [...items.slice(0, index), child, ...items.slice(index + 1)];
  }

  private withKey(object: IJsonObject, key: string, child: JsonValue | undefined): IJsonObject {
    if (child === undefined) {
      return Object.fromEntries(Object.entries(object).filter(([name]) => name !== key));
    }
    if (!Object.hasOwn(object, key)) {
      return { ...object, [key]: child };
    }
    return Object.fromEntries(
      Object.entries(object).map(([name, item]) => [name, name === key ? child : item]),
    );
  }
}

/**
 * The one `SpecPointerService` every module and runtime shares (M17).
 *
 * @remarks
 * The service holds no state, so the CLI's openapi module and the serverless runner bundles, which
 * cannot share a module instance, all read pointers through this one instance.
 */
export const specPointerService = new SpecPointerService();
