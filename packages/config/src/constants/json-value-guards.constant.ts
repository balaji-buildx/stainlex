import type { IJsonObject, JsonValue } from '../interfaces/i-json-value.js';

/**
 * Whether parsed data is plain JSON all the way down: what YAML parsed to plain data holds.
 *
 * @param value - the data.
 * @returns the narrowing.
 */
export const isJsonValue = (value: unknown): value is JsonValue => {
  if (Array.isArray(value)) {
    return value.every((item: unknown) => isJsonValue(item));
  }
  if (typeof value === 'object' && value !== null) {
    return Object.values(value).every((child: unknown) => isJsonValue(child));
  }
  return (
    value === null ||
    typeof value === 'string' ||
    typeof value === 'number' ||
    typeof value === 'boolean'
  );
};

/**
 * Whether a JSON value is an array. `Array.isArray` alone does not narrow a read-only array out of
 * a union, so every reader of JSON shares this guard.
 *
 * @param value - the value, if there is one.
 * @returns the narrowing.
 */
export const isJsonArray = (value: JsonValue | undefined): value is readonly JsonValue[] =>
  Array.isArray(value);

/**
 * Whether a JSON value is an object rather than an array, a scalar or nothing.
 *
 * @param value - the value, if there is one.
 * @returns the narrowing.
 */
export const isJsonObject = (value: JsonValue | undefined): value is IJsonObject =>
  typeof value === 'object' && value !== null && !Array.isArray(value);
