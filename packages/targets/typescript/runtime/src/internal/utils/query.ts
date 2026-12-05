import { StainlexError } from '../../core/error';

/**
 * How a query string encodes arrays and nested objects: the SDK's `query_settings.array_format` and
 * `nested_format`.
 */
export type QueryFormat = {
  arrayFormat: 'comma' | 'repeat' | 'indices' | 'brackets';
  nestedFormat: 'brackets' | 'dots';
};

/**
 * The query format this SDK sends, which the client passes to `stringifyQuery`.
 */
export const queryFormat: QueryFormat = {
  arrayFormat: /* @stainlex-slot queryArrayFormat */ 'comma',
  nestedFormat: /* @stainlex-slot queryNestedFormat */ 'brackets',
};

/**
 * Encodes a request's query as a query string, without the leading `?`.
 *
 * Each pair is `encodeURIComponent(key)=encodeURIComponent(value)`, joined by `&` in key order, so a
 * space is `%20`. An array is one comma-separated value (`comma`), one pair per item (`repeat`), or one
 * pair per item with `[index]` (`indices`) or `[]` (`brackets`) after the key; pairs are never
 * collapsed. A nested object is one pair per member, depth first, keyed `name[member]` (`brackets`) or
 * `name.member` (`dots`). An object inside an array is encoded only under `indices`. `undefined`
 * sends nothing and `null` is sent empty (`key=`).
 *
 * @param query - the query.
 * @param format - the array and nested formats; this SDK's `queryFormat` when not given, so the
 *   reference one-argument call (`stringifyQuery(query)`) encodes as the client does.
 */
export const stringifyQuery = (query: object, format: QueryFormat = queryFormat): string => {
  const entries: Array<[string, unknown]> = Object.entries(query);
  return entries
    .flatMap(([name, value]) => encodeQueryValue(name, value, format))
    .map(([key, encoded]) => `${encodeURIComponent(key)}=${encodeURIComponent(encoded)}`)
    .join('&');
};

/** Encodes one query value as the name and value pairs it sends. */
const encodeQueryValue = (name: string, value: unknown, format: QueryFormat): Array<[string, string]> => {
  if (value === undefined) {
    return [];
  }
  if (Array.isArray(value)) {
    const items: unknown[] = value;
    return encodeArray(name, items, format);
  }
  if (isPlainObject(value)) {
    const members: Array<[string, unknown]> = Object.entries(value);
    return members.flatMap(([key, member]) =>
      encodeQueryValue(format.nestedFormat === 'dots' ? `${name}.${key}` : `${name}[${key}]`, member, format),
    );
  }
  return [[name, encodeScalar(name, value)]];
};

/** Encodes an array in the format's array format. */
const encodeArray = (name: string, items: unknown[], format: QueryFormat): Array<[string, string]> => {
  switch (format.arrayFormat) {
    case 'comma':
      return [[name, items.map((item) => encodeCommaItem(name, item)).join(',')]];
    case 'indices':
      return items.flatMap((item, index) => encodeQueryValue(`${name}[${index}]`, item, format));
    case 'repeat':
      return items.flatMap((item) => encodeQueryValue(name, refuseObjectItem(name, item), format));
    case 'brackets':
      return items.flatMap((item) => encodeQueryValue(`${name}[]`, refuseObjectItem(name, item), format));
  }
};

/**
 * Encodes one item of an array, for its comma-separated value: `undefined` and `null` are empty, and
 * a nested array is joined in.
 */
const encodeCommaItem = (name: string, item: unknown): string => {
  if (item === undefined) {
    return '';
  }
  if (Array.isArray(item)) {
    const items: unknown[] = item;
    return items.map((nested) => encodeCommaItem(name, nested)).join(',');
  }
  return encodeScalar(name, refuseObjectItem(name, item));
};

/**
 * Returns an array item that is not an object. An object inside an array is encoded only under the
 * `indices` array format, so anywhere else it is refused rather than dropped.
 */
const refuseObjectItem = (name: string, item: unknown): unknown => {
  if (isPlainObject(item)) {
    throw new StainlexError(
      `Cannot encode the query parameter ${name}: an object inside an array is not supported.`,
    );
  }
  return item;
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
