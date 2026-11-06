import { StainlexError } from '../../core/error';

/**
 * Encodes a request's query as a query string, without the leading `?`.
 *
 * An array becomes one comma-separated value (`ids=a,b`); a nested object becomes one pair per member
 * with bracketed keys, depth first in key order (`metadata[key]=value`); `undefined` sends nothing and
 * `null` is sent empty. The pairs are percent-encoded as a URL's search parameters encode them, and a
 * later pair replaces an earlier one with the same name.
 */
export const stringifyQuery = (query: object): string => {
  const params = new URLSearchParams();
  const entries: Array<[string, unknown]> = Object.entries(query);
  for (const [name, value] of entries) {
    for (const [key, encoded] of encodeQueryValue(name, value)) {
      params.set(key, encoded);
    }
  }
  return params.toString();
};

/** Encodes one query value as the name and value pairs it sends. */
const encodeQueryValue = (name: string, value: unknown): Array<[string, string]> => {
  if (value === undefined) {
    return [];
  }
  if (Array.isArray(value)) {
    const items: unknown[] = value;
    return [[name, items.map((item) => encodeArrayItem(name, item)).join(',')]];
  }
  if (isPlainObject(value)) {
    const members: Array<[string, unknown]> = Object.entries(value);
    return members.flatMap(([key, member]) => encodeQueryValue(`${name}[${key}]`, member));
  }
  return [[name, encodeScalar(name, value)]];
};

/**
 * Encodes one item of an array, for its comma-separated value: `undefined` and `null` are empty. An
 * object inside an array has no default encoding, so it is refused rather than dropped.
 */
const encodeArrayItem = (name: string, item: unknown): string => {
  if (item === undefined) {
    return '';
  }
  if (Array.isArray(item)) {
    const items: unknown[] = item;
    return items.map((nested) => encodeArrayItem(name, nested)).join(',');
  }
  if (isPlainObject(item)) {
    throw new StainlexError(
      `Cannot encode the query parameter ${name}: an object inside an array is not supported.`,
    );
  }
  return encodeScalar(name, item);
};

/** Encodes a string, number or boolean as its text, and `null` as empty; any other type is refused. */
const encodeScalar = (name: string, value: unknown): string => {
  if (value === null) {
    return '';
  }
  if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') {
    return String(value);
  }
  throw new StainlexError(
    `Cannot encode the query parameter ${name}: only plain objects, arrays, strings, numbers, booleans and null are supported, not a ${typeof value}.`,
  );
};

const isPlainObject = (value: unknown): value is object =>
  typeof value === 'object' &&
  value !== null &&
  (Object.getPrototypeOf(value) === Object.prototype || Object.getPrototypeOf(value) === null);
