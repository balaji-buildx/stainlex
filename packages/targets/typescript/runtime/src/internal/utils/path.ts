import { StainlexError } from '../../core/error';

/** A value that would make an invalid path, where it sits in the built path and why. */
type InvalidSegment = { start: number; length: number; error: string };

/** Every character RFC 3986 §3.3 lets a path segment hold unencoded; a run of any other is encoded. */
const unsafePathCharacters = /[^A-Za-z0-9\-._~!$&'()*+,;=:@]+/g;

/** A whole `.` or `..` segment, plain or percent-encoded, which would move the request up the path. */
const dotSegment = /(?<=^|\/)(?:\.|%2e){1,2}(?=\/|$)/gi;

/** Where the path ends and the query or fragment begins. */
const queryOrFragmentStart = /[?#]/;

/**
 * Percent-encodes what a path segment may not hold, keeping the characters it may (RFC 3986 §3.3:
 * unreserved characters, sub-delimiters, `:` and `@`) as they are.
 *
 * @param value - the text to encode.
 * @returns the encoded text.
 */
export function encodeURIPath(value: string): string {
  return value.replace(unsafePathCharacters, encodeURIComponent);
}

/** An object with no prototype, the fallback where a value has no `hasOwnProperty` to read. */
const emptyObject: object = Object.freeze(Object.create(null) as object);

/**
 * Gives the `Object.prototype.toString` of the realm a value comes from: the `toString` of the
 * prototype of the prototype of its `hasOwnProperty` (a function of that realm), so an object from
 * another realm, such as a `vm` context or an iframe, is judged by its own realm's default.
 */
function readRealmObjectToString(value: object): unknown {
  const objectPrototype = readPrototype(readPrototype(Reflect.get(value, 'hasOwnProperty')));
  return objectPrototype === emptyObject ? undefined : Reflect.get(objectPrototype, 'toString');
}

/** Gives a value's prototype, or the empty object when the value is no object or has none. */
function readPrototype(value: unknown): object {
  const prototype: unknown = isObjectLike(value) ? Object.getPrototypeOf(value) : null;
  return isObjectLike(prototype) ? prototype : emptyObject;
}

/** Whether a value is an object or a function: something that has a prototype chain. */
function isObjectLike(value: unknown): value is object {
  return (typeof value === 'object' && value !== null) || typeof value === 'function';
}

/**
 * Whether a value cannot be a path parameter: `null`, `undefined`, or an object whose `toString` is
 * its realm's default, so its text would be `[object …]`.
 */
function isInvalidPathValue(value: unknown): boolean {
  if (value === null || value === undefined) {
    return true;
  }
  return typeof value === 'object' && Reflect.get(value, 'toString') === readRealmObjectToString(value);
}

/** The empty text a value is added to, so `writeValueText` converts it as `+` does. */
const emptyText = '';

/**
 * Writes a value as text the way `'' + value` does, as the reference SDK does: an object is turned
 * into a primitive with the `default` hint (`valueOf` before `toString`), where `String(value)` and a
 * template literal use the `string` hint.
 */
function writeValueText(value: unknown): string {
  // The assertion only lets `+` accept the value: `+` converts whatever it is given.
  return emptyText + (value as string);
}

/** Names a value's type for an error message: `Null`, `Undefined`, `Object`, `Math`. */
function describeValueType(value: unknown): string {
  return Object.prototype.toString.call(value).slice('[object '.length, -1);
}

/** Lists the whole `.` and `..` segments of a built path's path part. */
function findDotSegments(builtPath: string): InvalidSegment[] {
  const pathPart = builtPath.split(queryOrFragmentStart, 1)[0] ?? '';
  return [...pathPart.matchAll(dotSegment)].map((match) => ({
    start: match.index,
    length: match[0].length,
    error: `Value "${match[0]}" can't be safely passed as a path parameter`,
  }));
}

/** The error for a path with invalid segments: each reason, the path, and a `^` line under them. */
function buildInvalidPathError(builtPath: string, invalidSegments: InvalidSegment[]): StainlexError {
  const ordered = [...invalidSegments].sort((first, second) => first.start - second.start);
  let lastEnd = 0;
  const underline = ordered
    .map(({ start, length }) => {
      const marks = `${' '.repeat(start - lastEnd)}${'^'.repeat(length)}`;
      lastEnd = start + length;
      return marks;
    })
    .join('');
  const reasons = ordered.map(({ error }) => error).join('\n');
  return new StainlexError(
    `Path parameters result in path with invalid segments:\n${reasons}\n${builtPath}\n${underline}`,
  );
}

/**
 * Builds a template tag that writes a request path from its values: each value in the path part is
 * encoded with `pathEncoder`, and each after a `?` or `#` as a URI component.
 *
 * The tag throws the SDK's base error, `StainlexError`, instead of sending a request elsewhere than
 * meant: when a value is `null`, `undefined` or an object whose `toString` is its realm's default, or
 * when the values make a whole `.` or `..` segment. The message lists every such value and underlines
 * it in the built path.
 *
 * @param pathEncoder - how a value in the path part is encoded; `encodeURIPath` by default.
 * @returns the tag.
 */
export const createPathTagFunction =
  (pathEncoder: (value: string) => string = encodeURIPath) =>
  (statics: readonly string[], ...params: readonly unknown[]): string => {
    if (statics.length === 1) {
      return statics[0] ?? '';
    }
    let isAfterPath = false;
    const invalidSegments: InvalidSegment[] = [];
    let builtPath = '';
    statics.forEach((staticPart, index) => {
      isAfterPath ||= queryOrFragmentStart.test(staticPart);
      builtPath += staticPart;
      if (index === params.length) {
        return;
      }
      const value = params[index];
      const text = writeValueText(value);
      if (isInvalidPathValue(value)) {
        invalidSegments.push({
          start: builtPath.length,
          length: text.length,
          error: `Value of type ${describeValueType(value)} is not a valid path parameter`,
        });
        builtPath += text;
        return;
      }
      builtPath += (isAfterPath ? encodeURIComponent : pathEncoder)(text);
    });
    invalidSegments.push(...findDotSegments(builtPath));
    if (invalidSegments.length > 0) {
      throw buildInvalidPathError(builtPath, invalidSegments);
    }
    return builtPath;
  };

/**
 * Writes a request path from a template, encoding each value and refusing one that would make an
 * unsafe or meaningless path (see `createPathTagFunction`): `` path`/v1/files/${fileID}` ``.
 */
export const path = /* @__PURE__ */ createPathTagFunction(encodeURIPath);
