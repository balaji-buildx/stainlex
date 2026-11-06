import { StainlexError } from '../../core/error';

/** A URL scheme at the start of a string, such as `https://`. */
const startsWithSchemeRegexp = /^[a-z][a-z0-9+.-]*:\/\//i;

/**
 * Whether a path is a full URL with its own scheme, so is not appended to the client's base URL.
 */
export const isAbsoluteURL = (url: string): boolean => startsWithSchemeRegexp.test(url);

/**
 * Narrows a value to an array, including a readonly one, which `Array.isArray` does not.
 */
export const isReadonlyArray = (value: unknown): value is readonly unknown[] => Array.isArray(value);

/**
 * Whether an object has no enumerable property. A missing object counts as empty.
 */
export const isEmptyObj = (obj: object | null | undefined): boolean => {
  if (!obj) {
    return true;
  }
  for (const _key in obj) {
    return false;
  }
  return true;
};

/**
 * Whether an object has a key of its own, not one it inherits.
 */
export const hasOwn = <T extends object = object>(obj: T, key: PropertyKey): key is keyof T =>
  Object.prototype.hasOwnProperty.call(obj, key);

/**
 * Returns a number that is an integer of 0 or more.
 *
 * @throws StainlexError when the value is not an integer, or is negative.
 */
export const validatePositiveInteger = (name: string, n: unknown): number => {
  if (typeof n !== 'number' || !Number.isInteger(n)) {
    throw new StainlexError(`${name} must be an integer`);
  }
  if (n < 0) {
    throw new StainlexError(`${name} must be a positive integer`);
  }
  return n;
};

/**
 * Parses JSON text, giving `undefined` rather than throwing when the text is not JSON.
 */
export const safeJSON = (text: string): unknown => {
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
};
