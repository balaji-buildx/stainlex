type HeaderValue = string | undefined | null;

/**
 * Headers in any form a caller may pass them. In a plain object, `null` removes a header that an
 * earlier set added, and `undefined` leaves it as it was.
 */
export type HeadersLike = Headers | Record<string, HeaderValue | readonly HeaderValue[]> | undefined | null;

/**
 * Merges header sets from left to right into one `Headers`.
 *
 * A later set replaces every earlier value of a header it names, matching names case-insensitively;
 * it never appends to them. A `null` value removes the header.
 */
export const buildHeaders = (headerSets: readonly HeadersLike[]): Headers => {
  const merged = new Headers();
  for (const headers of headerSets) {
    for (const [name, value] of entriesOf(headers)) {
      setHeader(merged, name, value);
    }
  }
  return merged;
};

const entriesOf = (headers: HeadersLike): Array<[string, HeaderValue | readonly HeaderValue[]]> => {
  if (headers === undefined || headers === null) {
    return [];
  }
  if (headers instanceof Headers) {
    const entries: Array<[string, string]> = [];
    headers.forEach((value, name) => {
      entries.push([name, value]);
    });
    return entries;
  }
  return Object.entries(headers);
};

const setHeader = (target: Headers, name: string, value: HeaderValue | readonly HeaderValue[]): void => {
  const values = typeof value === 'string' || value === null || value === undefined ? [value] : value;
  if (values.every((item) => item === undefined)) {
    return;
  }
  target.delete(name);
  for (const item of values) {
    if (typeof item === 'string') {
      target.append(name, item);
    }
  }
};
