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

/** One header occurrence: its name and value, or `null` for "this name is removed". */
type HeaderPair = readonly [name: string, value: string | null];

/**
 * Lists the pairs one row of a header set contributes. `undefined` values are skipped, so a row with
 * nothing else contributes nothing. When `replaces` is set (a plain object's key), a `null` pair leads,
 * so the row's values take the place of any earlier ones instead of joining them.
 */
const pairsOfRow = (
  row: ReadonlyArray<HeaderValue | readonly HeaderValue[]>,
  replaces: boolean,
): HeaderPair[] => {
  const [name, rawValue] = row;
  if (typeof name !== 'string') {
    throw new TypeError('A header name must be a string.');
  }
  const candidates = isReadonlyArray(rawValue) ? rawValue : [rawValue];
  const pairs = candidates.flatMap((value): HeaderPair[] => (value === undefined ? [] : [[name, value]]));
  return replaces && pairs.length > 0 ? [[name, null], ...pairs] : pairs;
};

/**
 * Flattens one header set, whatever its form, into the pairs to apply in order.
 */
const collectPairs = (headers: HeadersLike): HeaderPair[] => {
  if (headers === undefined || headers === null) {
    return [];
  }
  if (brand_privateNullableHeaders in headers) {
    const { values, nulls } = headers as NullableHeaders;
    return [...values.entries(), ...Array.from(nulls, (name): HeaderPair => [name, null])];
  }
  if (headers instanceof Headers) {
    return [...headers.entries()];
  }
  if (isReadonlyArray(headers)) {
    return (headers as ReadonlyArray<readonly HeaderValue[]>).flatMap((row) => pairsOfRow(row, false));
  }
  return Object.entries(headers).flatMap((entry) => pairsOfRow(entry, true));
};

/**
 * Merges header sets from left to right into one `NullableHeaders`.
 *
 * The first time a set names a header, whatever was merged under that name before is dropped, matching
 * names case-insensitively; after that the set's own values for it append. A `null` removes the header
 * and records its lowercase name in `nulls`; a later value for the name takes it out of `nulls` again.
 */
export const buildHeaders = (newHeaders: HeadersLike[]): NullableHeaders => {
  const values = new Headers();
  const nulls = new Set<string>();
  for (const headerSet of newHeaders) {
    const namesInSet = new Set<string>();
    for (const [name, value] of collectPairs(headerSet)) {
      const key = name.toLowerCase();
      if (!namesInSet.has(key)) {
        namesInSet.add(key);
        values.delete(name);
      }
      if (value === null) {
        values.delete(name);
        nulls.add(key);
      } else {
        values.append(name, value);
        nulls.delete(key);
      }
    }
  }
  return { [brand_privateNullableHeaders]: true, values, nulls };
};

/**
 * The response header that carries the ID the API gave a request, read by `withResponse()`, onto a
 * parsed body's `_request_id` and onto an `APIError`'s `requestID`. UNCONFIRMED (M2-Q15): the
 * reference SDK reads its own API's header, and no source says which header a Stainless SDK reads for
 * another API.
 */
export const requestIDHeader = 'x-request-id';
