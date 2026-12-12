import { isJsonArray, isJsonObject, type JsonValue } from '@stainlex/config';

import { JsonPathUnsupportedException } from '../exceptions/json-path-unsupported.exception.js';
import type { IJsonPathSegment } from '../interfaces/i-json-path-segment.js';

/** One step after `$`: `.name`, `[n]`, `[-n]`, `['name']` or `["name"]`. */
const segmentSource = String.raw`\.([A-Za-z0-9_-]+)|\[(-?\d+)\]|\['([^'\\]*)'\]|\["([^"\\]*)"\]`;

/**
 * Parses and reads the JSONPath subset of appendix A.4: `$`, `.name`, `['name']`, `[n]` and `[-n]`.
 *
 * @remarks
 * Wildcards, recursive descent, filters and slices are refused, not approximated: a path that cannot be
 * evaluated exactly must not pass quietly.
 */
export class JsonPathService {
  /**
   * Parses a path into its steps.
   *
   * @param path - the path as written.
   * @returns the steps after `$`; none for `$` alone.
   * @throws JsonPathUnsupportedException when the path does not start with `$` or has a step outside the subset.
   */
  parse(path: string): IJsonPathSegment[] {
    if (!path.startsWith('$')) {
      throw new JsonPathUnsupportedException(path, 'it does not start with $');
    }
    const stepPattern = new RegExp(segmentSource, 'y');
    const segments: IJsonPathSegment[] = [];
    stepPattern.lastIndex = 1;
    while (stepPattern.lastIndex < path.length) {
      const start = stepPattern.lastIndex;
      const match = stepPattern.exec(path);
      if (match === null) {
        throw new JsonPathUnsupportedException(
          path,
          `"${path.slice(start)}" is outside the subset`,
        );
      }
      segments.push(this.toSegment(match));
    }
    return segments;
  }

  /**
   * Reads the value a path points at.
   *
   * @param segments - the parsed path.
   * @param document - the JSON document.
   * @returns the value, which may be JSON `null`; `undefined` when a member or index is missing or a step meets
   *   a value of the wrong kind. A negative index counts from the end.
   */
  read(segments: readonly IJsonPathSegment[], document: JsonValue): JsonValue | undefined {
    let current: JsonValue | undefined = document;
    for (const segment of segments) {
      current = this.step(current, segment);
      if (current === undefined) {
        return undefined;
      }
    }
    return current;
  }

  /** One step from a value: a member of an object, or an element of an array. */
  private step(value: JsonValue | undefined, segment: IJsonPathSegment): JsonValue | undefined {
    if (segment.key !== null) {
      return isJsonObject(value) && Object.hasOwn(value, segment.key)
        ? value[segment.key]
        : undefined;
    }
    if (segment.index === null || !isJsonArray(value)) {
      return undefined;
    }
    return value[segment.index < 0 ? value.length + segment.index : segment.index];
  }

  /** The step one match of {@link segmentSource} stands for. */
  private toSegment(match: RegExpExecArray): IJsonPathSegment {
    if (match[2] !== undefined) {
      return { key: null, index: Number(match[2]) };
    }
    return { key: match[1] ?? match[3] ?? match[4] ?? '', index: null };
  }
}
