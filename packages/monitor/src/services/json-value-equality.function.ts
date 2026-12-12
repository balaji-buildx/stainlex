import { isJsonArray, isJsonObject, type JsonValue } from '@stainlex/config';

/**
 * Whether two JSON values are deeply and strictly equal: the same result as `node:util`'s `isDeepStrictEqual` on
 * JSON data, without a Node built-in (so the run path also runs on Workers).
 *
 * @param left - one JSON value.
 * @param right - the other.
 * @returns true when both are the same type and the same scalar, or arrays of equal length whose elements are equal
 *   in order, or objects with the same own keys (any order) whose values are equal. `NaN` equals `NaN` and `0` does
 *   not equal `-0`, as `Object.is` says.
 */
export function isJsonValueEqual(left: JsonValue, right: JsonValue): boolean {
  if (isJsonArray(left) || isJsonArray(right)) {
    return isArrayEqual(left, right);
  }
  if (isJsonObject(left) || isJsonObject(right)) {
    return isObjectEqual(left, right);
  }
  return Object.is(left, right);
}

/** Arrays are equal when both are arrays of one length and their elements are equal in order. */
function isArrayEqual(left: JsonValue, right: JsonValue): boolean {
  return (
    isJsonArray(left) &&
    isJsonArray(right) &&
    left.length === right.length &&
    left.every((element, index) => isJsonValueEqual(element, right[index] ?? null))
  );
}

/** Objects are equal when both are objects, their own keys match and each key's values are equal. */
function isObjectEqual(left: JsonValue, right: JsonValue): boolean {
  if (!isJsonObject(left) || !isJsonObject(right)) {
    return false;
  }
  const keys = Object.keys(left);
  return (
    keys.length === Object.keys(right).length &&
    keys.every(
      (key) => Object.hasOwn(right, key) && isJsonValueEqual(left[key] ?? null, right[key] ?? null),
    )
  );
}
