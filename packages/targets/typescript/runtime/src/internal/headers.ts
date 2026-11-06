import { isReadonlyArray } from './utils/values';

type HeaderValue = string | undefined | null;

/**
 * Headers in any form a caller may pass them. In a plain object, `null` removes a header that an
 * earlier set added, and `undefined` leaves it as it was. A list of `[name, value]` tuples appends.
 */
export type HeadersLike =
  | Headers
  | readonly HeaderValue[][]
  | Record<string, HeaderValue | readonly HeaderValue[]>
  | undefined
  | null
  | NullableHeaders;

const brand_privateNullableHeaders = Symbol.for('brand.privateNullableHeaders') as symbol & {
  description: 'brand.privateNullableHeaders';
};

/**
 * @internal
 * Merged headers that remember which names were set to `null`, so a later merge can still remove
 * those names from the headers it is laid over.
 */
export type NullableHeaders = {
  /** Brand check, prevents callers creating a NullableHeaders. */
  [_: typeof brand_privateNullableHeaders]: true;
  /** The merged headers. */
  values: Headers;
  /** The lowercase names of headers set to `null`. */
  nulls: Set<string>;
};

/**
 * Yields every `[name, value]` of one header set; a `null` value means "remove this header".
 *
 * An object key replaces the header, so it yields a `null` before its values; a tuple row or a
 * `Headers` entry only appends.
 */
function* iterateHeaders(headers: HeadersLike): IterableIterator<readonly [string, string | null]> {
  if (!headers) {
    return;
  }

  if (brand_privateNullableHeaders in headers) {
    const { values, nulls } = headers as NullableHeaders;
    yield* values.entries();
    for (const name of nulls) {
      yield [name, null];
    }
    return;
  }

  let shouldClear = false;
  let rows: Iterable<ReadonlyArray<HeaderValue | readonly HeaderValue[]>>;
  if (headers instanceof Headers) {
    rows = headers.entries();
  } else if (isReadonlyArray(headers)) {
    rows = headers as ReadonlyArray<readonly HeaderValue[]>;
  } else {
    shouldClear = true;
    rows = Object.entries(headers);
  }
  for (const row of rows) {
    const name = row[0];
    if (typeof name !== 'string') {
      throw new TypeError('expected header name to be a string');
    }
    const values = isReadonlyArray(row[1]) ? row[1] : [row[1]];
    let didClear = false;
    for (const value of values) {
      if (value === undefined) {
        continue;
      }
      if (shouldClear && !didClear) {
        didClear = true;
        yield [name, null];
      }
      yield [name, value];
    }
  }
}

/**
 * Merges header sets from left to right into one `NullableHeaders`.
 *
 * A later set replaces every earlier value of a header it names, matching names case-insensitively;
 * it never appends to them, except for the rows of a tuple list or the entries of a `Headers`. A
 * `null` value removes the header and records its name in `nulls`.
 */
export const buildHeaders = (newHeaders: HeadersLike[]): NullableHeaders => {
  const targetHeaders = new Headers();
  const nullHeaders = new Set<string>();
  for (const headers of newHeaders) {
    const seenHeaders = new Set<string>();
    for (const [name, value] of iterateHeaders(headers)) {
      const lowerName = name.toLowerCase();
      if (!seenHeaders.has(lowerName)) {
        targetHeaders.delete(name);
        seenHeaders.add(lowerName);
      }
      if (value === null) {
        targetHeaders.delete(name);
        nullHeaders.add(lowerName);
      } else {
        targetHeaders.append(name, value);
        nullHeaders.delete(lowerName);
      }
    }
  }
  return { [brand_privateNullableHeaders]: true, values: targetHeaders, nulls: nullHeaders };
};
